import { z } from "zod";
import { responseText } from "@/features/documents/server/analyze-document.server";
import { premiumStatusForEmail } from "@/features/premium/access.server";
import { createCookieClient } from "@/integrations/supabase/cookie-client.server";
import { assertAiQuota } from "@/infrastructure/ai/quota.server";
import { readJson, RequestBodyError } from "@/infrastructure/http/server/request-body.server";
import { captureGeminiGeneration } from "@/infrastructure/telemetry/ai-observability.server";

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
const MAX_OUTPUT_TOKENS = 2048;

const ci = z.number().finite();
const label = z.string().trim().max(200);
const question = z.string().trim().min(1).max(1000);

const requestSchema = z.object({
  question,
  history: z.array(z.object({ question, answer: z.string().max(2000) })).max(4),
  context: z.object({
    stage: z.enum(["inventory", "optimization", "credits"]),
    pathway: label.default(""),
    baseline: z
      .object({ ci, parts: z.record(z.string().max(120), ci) })
      .refine((value) => Object.keys(value.parts).length <= 40)
      .nullable(),
    scenario: z.object({ ci, target: ci.nullable() }).nullable().default(null),
    program: label.nullable().default(null),
    missingFields: z.array(label).max(20).default([]),
  }),
});

export type CivantaAssistantRequest = z.infer<typeof requestSchema>;

const instructions = [
  "You are the CIVanta Assistant inside a fuel carbon-intensity (CI) calculator.",
  "Explain lifecycle CI terms and the user's current calculation in plain language, in two to six short sentences or a short list.",
  "Use only the numbers in the supplied context for this user's results; never invent results, emission factors, regulatory values or credit prices.",
  "If the context lacks what is needed, say which input or calculation step the user should complete.",
  "CI is reported in g CO₂e/MJ. Regulatory programs (LCFS, RFS/RINs, 45Z) have their own rules; describe them generally and say that eligibility must be confirmed against the program.",
  "Do not claim to change inputs; you can only explain. Plain text only, no Markdown headings or tables.",
  "Reply in the language of the question.",
].join(" ");

export async function answerCivantaQuestion(input: CivantaAssistantRequest, userId: string) {
  const key = process.env["GEMINI_API_KEY"];
  if (!key) throw new Error("Missing provider configuration");
  const model = process.env["GEMINI_TEXT_MODEL"] || "gemini-3.8-flash";
  const startedAt = Date.now();
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instructions }] },
        contents: [
          ...input.history.flatMap((turn) => [
            { role: "user", parts: [{ text: turn.question }] },
            { role: "model", parts: [{ text: turn.answer }] },
          ]),
          {
            role: "user",
            parts: [
              {
                text: JSON.stringify({
                  question: input.question,
                  calculatorContext: input.context,
                }),
              },
            ],
          },
        ],
        generationConfig: {
          thinkingConfig: { thinkingLevel: "low" },
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          temperature: 0.3,
        },
      }),
    },
  );
  if (!response.ok) throw new Error("Provider request failed");
  const payload = await response.json();
  await captureGeminiGeneration({
    spanName: "civanta_assistant",
    model,
    response: payload,
    startedAt,
    distinctId: userId,
    maxTokens: MAX_OUTPUT_TOKENS,
  });
  const answer = responseText(payload);
  if (!answer) throw new Error("Empty provider response");
  return { answer: answer.slice(0, 4000) };
}

export async function handleCivantaAssistant(request: Request) {
  try {
    const { client } = createCookieClient(request);
    const { data, error } = await client.auth.getUser();
    if (error || !data.user)
      return Response.json(
        { error: "Sign in to ask the CIVanta Assistant." },
        { status: 401, headers },
      );
    const userId = data.user.id;
    const email = data.user.email_confirmed_at ? data.user.email : undefined;
    const { premium } = await premiumStatusForEmail(client, email, request);
    if (!premium)
      return Response.json(
        { error: "AI answers are a CIVanta Pro feature." },
        { status: 403, headers },
      );
    const input = requestSchema.safeParse(await readJson(request, 32_768));
    if (!input.success)
      return Response.json(
        { error: "Enter a question of up to 1,000 characters." },
        { status: 400, headers },
      );
    assertAiQuota(`civanta-assistant:${userId}`, 12);
    return Response.json(await answerCivantaQuestion(input.data, userId), { headers });
  } catch (error) {
    if (error instanceof RequestBodyError)
      return Response.json({ error: error.message }, { status: error.status, headers });
    if (error instanceof Error && error.message.startsWith("Too many AI requests"))
      return Response.json({ error: error.message }, { status: 429, headers });
    return Response.json(
      { error: "The assistant could not answer. Please try again." },
      { status: 502, headers },
    );
  }
}
