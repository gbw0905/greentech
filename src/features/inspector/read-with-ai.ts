import { checklistFor } from "./checklist";
import type { DocumentType, InspectorDocument, InspectorFile } from "./contracts";
import type { ProgramId } from "./programs";
import { aiLimit, usableReadings, type Reading } from "./readings";
import { addReadings, loadDocument } from "./store";

/** Nothing is gained by trying the next file after one of these. */
export class ReadingUnavailable extends Error {}

/**
 * Sends one document to the server, which asks Gemini for its figures and keeps no copy.
 * The API key stays on the server.
 *
 * POST /api/inspector-read, form fields `file`, `pathwayId` and `program`
 * 200 { readings: [{ inputKey, amount, unit, periodStart, periodEnd, location, sourceText }] }
 * 401 signed out, 403 not a Pro member, 429 too many requests, other errors { error }
 */
export async function requestReadings(
  document: { name: string; type: DocumentType; size: number; contents: BlobPart },
  file: { pathwayId: string; program: ProgramId },
  signal?: AbortSignal,
): Promise<Reading[]> {
  const limit = aiLimit(document);
  if (limit) throw new Error(limit);
  const body = new FormData();
  body.set("file", new Blob([document.contents]), document.name);
  body.set("pathwayId", file.pathwayId);
  body.set("program", file.program);
  const response = await fetch("/api/inspector-read", {
    method: "POST",
    body,
    credentials: "same-origin",
    ...(signal ? { signal } : {}),
  });
  if (response.status === 401) throw new ReadingUnavailable("Sign in to read files with AI.");
  if (response.status === 403)
    throw new ReadingUnavailable("Reading files with AI is a CIVanta Pro feature.");
  if (response.status === 404)
    throw new ReadingUnavailable(
      "AI reading is not switched on yet. Enter the figures by hand for now.",
    );
  if (response.status === 429)
    throw new ReadingUnavailable("Too many files at once. Wait a minute, then try again.");
  const isJson = response.headers.get("content-type")?.includes("application/json");
  const payload = (isJson ? await response.json() : null) as { error?: unknown } | null;
  if (!response.ok || !payload)
    throw new Error(
      typeof payload?.error === "string"
        ? payload.error
        : "AI could not read this file. Try again or enter the figures by hand.",
    );
  return usableReadings(payload, checklistFor(file));
}

/** Reads a document of a verification file. The figures count at once and can be edited. */
export function readWithAi(file: InspectorFile, document: InspectorDocument) {
  // Leaving the screen does not stop a scan, so a second one would add the figures twice.
  const running = scans.get(document.id) ?? scan(file, document);
  scans.set(document.id, running);
  return running.finally(() => scans.delete(document.id));
}

const scans = new Map<string, Promise<void>>();

async function scan(file: InspectorFile, document: InspectorDocument) {
  const contents = await loadDocument(document.id);
  await addReadings(file.id, document.id, await requestReadings({ ...document, contents }, file));
}
