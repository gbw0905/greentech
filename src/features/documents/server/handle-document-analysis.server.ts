import { readForm, RequestBodyError } from "@/infrastructure/http/server/request-body.server";
import { assertAiQuota } from "@/infrastructure/ai/quota.server";
import { getPostHogClient } from "@/infrastructure/telemetry/posthog.server";
import type { DocumentAnalysis } from "@/features/documents/contracts";
import type { DocumentAnalysisTrace } from "@/features/documents/server/analyze-document.server";

type AnalysisRequestFacts = {
  fileType?: string;
  fileSizeKb?: number;
  keywordCount?: number;
};

function requestFacts(file: File, query: string): AnalysisRequestFacts {
  return {
    fileType: file.name.toLowerCase().split(".").pop() ?? "unknown",
    fileSizeKb: Math.round(file.size / 1024),
    keywordCount: query.split(/[,;\n]+/).filter((keyword) => keyword.trim()).length,
  };
}

/** Analytics must never change the response, so every failure here is swallowed. */
async function captureAnalysisEvent(
  userId: string,
  event: "document_analysis_completed" | "document_analysis_failed",
  properties: Record<string, unknown>,
) {
  const posthog = getPostHogClient();
  if (!posthog) return;
  try {
    posthog.capture({
      distinctId: userId,
      event,
      properties: { feature: "document_analyzer", ...properties },
    });
    await posthog.flush().catch(() => {});
  } catch {
    // ignore
  }
}

function analysisProperties(result: DocumentAnalysis) {
  const { supported, unsupported } = result.keywordCoverage;
  return {
    found: result.found,
    analysis_mode: result.analysisMode,
    extracted_characters: result.extractedCharacters,
    evidence_sections: result.evidenceSections,
    key_point_count: result.keyPoints.length,
    citation_count: result.citations.length,
    connection_count: result.connections.length,
    answer_words: result.answer.split(/\s+/).filter(Boolean).length,
    keywords: result.keywordsUsed.map((keyword) => keyword.toLocaleLowerCase()),
    keywords_supported: supported.map((keyword) => keyword.toLocaleLowerCase()),
    keywords_unsupported: unsupported.map((keyword) => keyword.toLocaleLowerCase()),
    keyword_coverage_pct: result.keywordsUsed.length
      ? Math.round((supported.length / result.keywordsUsed.length) * 100)
      : 0,
    input_tokens: result.usage.inputTokens,
    output_tokens: result.usage.outputTokens,
    thinking_tokens: result.usage.thinkingTokens,
    total_tokens: result.usage.totalTokens,
  };
}

function traceProperties(trace: DocumentAnalysisTrace) {
  return {
    $ai_trace_id: trace.traceId,
    extract_ms: trace.extractMs,
    model_ms: trace.modelMs,
    total_sections: trace.totalSections,
    evidence_characters: trace.evidenceCharacters,
    finish_reason: trace.finishReason,
    model_citations: trace.modelCitations,
    model_connections: trace.modelConnections,
  };
}

export async function handleDocumentAnalysis(request: Request): Promise<Response> {
  const startedAt = Date.now();
  const trace: DocumentAnalysisTrace = { traceId: crypto.randomUUID() };
  let userId: string | null = null;
  let facts: AnalysisRequestFacts = {};
  try {
    const { userIdFromRequest } = await import("@/features/auth/server/user-from-request.server");
    userId = await userIdFromRequest(request);
    if (!userId) {
      return Response.json({ error: "Sign in to analyze documents." }, { status: 401 });
    }

    assertAiQuota(`document:${userId}`, 4);
    const form = await readForm(request, 15 * 1024 * 1024 + 64 * 1024);
    const file = form.get("file");
    const query = form.get("query");

    if (!(file instanceof File)) {
      return Response.json({ error: "Choose a document to analyze." }, { status: 400 });
    }
    if (typeof query !== "string" || query.length > 2000) {
      return Response.json({ error: "Enter keywords or a topic." }, { status: 400 });
    }

    const { analyzeDocument } = await import("@/features/documents/server/analyze-document.server");
    facts = requestFacts(file, query);
    const result = await analyzeDocument(file, query, userId, trace);

    // Persist the analysis and the original file for the user's history
    let historySaved = false;
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const ext = file.name.toLowerCase().split(".").pop() ?? "bin";
      const analysisId = crypto.randomUUID();
      const storagePath = `${userId}/${analysisId}.${ext}`;

      // Upload the original file to the "doc" bucket
      const fileBuffer = Buffer.from(await file.arrayBuffer());
      const { error: uploadError } = await supabaseAdmin.storage
        .from("doc")
        .upload(storagePath, fileBuffer, {
          contentType: "application/octet-stream",
          upsert: false,
        });
      if (uploadError) console.error("failed to upload document file", uploadError);

      const { error: insertError } = await supabaseAdmin.from("document_analyses").insert({
        id: analysisId,
        user_id: userId,
        file_name: result.fileName,
        file_type: result.fileType,
        keywords: result.keywordsUsed,
        analysis: JSON.parse(JSON.stringify(result)),
        file_path: uploadError ? null : storagePath,
      });
      if (insertError) {
        if (!uploadError) await supabaseAdmin.storage.from("doc").remove([storagePath]);
        throw insertError;
      }
      historySaved = true;
      if (!uploadError) result.analysisId = analysisId;
    } catch (saveError) {
      console.error("failed to save analysis history", saveError);
    }

    await captureAnalysisEvent(userId, "document_analysis_completed", {
      file_type: facts.fileType,
      file_size_kb: facts.fileSizeKb,
      keyword_count: result.keywordsUsed.length,
      ...analysisProperties(result),
      ...traceProperties(trace),
      // Citations and connections the model returned that failed source validation.
      dropped_citations:
        trace.modelCitations === undefined
          ? undefined
          : Math.max(0, trace.modelCitations - result.citations.length),
      dropped_connections:
        trace.modelConnections === undefined
          ? undefined
          : Math.max(0, trace.modelConnections - result.connections.length),
      history_saved: historySaved,
      duration_ms: Date.now() - startedAt,
    });

    return Response.json(result);
  } catch (error) {
    if (error instanceof RequestBodyError)
      return Response.json({ error: error.message }, { status: error.status });
    const message = error instanceof Error ? error.message : "Document analysis failed.";
    const status = message.startsWith("Too many")
      ? 429
      : message.includes("Gemini request failed")
        ? 502
        : 400;
    console.error("document analysis failed", error);
    if (userId) {
      await captureAnalysisEvent(userId, "document_analysis_failed", {
        file_type: facts.fileType,
        file_size_kb: facts.fileSizeKb,
        keyword_count: facts.keywordCount,
        status,
        error_stage:
          trace.modelMs !== undefined
            ? "response_parsing"
            : trace.extractMs !== undefined
              ? "model"
              : facts.fileType
                ? "validation_or_extraction"
                : "request",
        error_message: message.slice(0, 200),
        ...traceProperties(trace),
        duration_ms: Date.now() - startedAt,
      });
    }
    const clientMessage =
      status === 429 ||
      /^(Enter |Use no more|Keep each|Unsupported file|The selected file|The file is larger|Select some text)/.test(
        message,
      )
        ? message
        : "Could not process the document. Please try again.";
    return Response.json({ error: clientMessage }, { status });
  }
}
