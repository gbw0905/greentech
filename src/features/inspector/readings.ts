import { z } from "zod";
import { convert, type ChecklistItem } from "./checklist.ts";
import { MAX_DOCUMENT_BYTES, recordInputSchema, type DocumentType } from "./contracts.ts";

const MAX_READINGS = 250;

const readingSchema = z.intersection(
  recordInputSchema,
  z.object({ sourceText: z.string().transform((text) => text.trim().slice(0, 300)) }),
);
export type Reading = z.infer<typeof readingSchema>;

/** Why AI cannot read this document, or null when it can. */
export function aiLimit(document: { type: DocumentType; size: number }): string | null {
  if (document.type === "xls") return "AI cannot read .xls files. Save it as .xlsx to scan it.";
  if (document.size > MAX_DOCUMENT_BYTES)
    return "AI reads files up to 4 MB, so enter these figures by hand.";
  return null;
}

/** Drops anything the model returned that is not a usable figure for this checklist. */
export function usableReadings(raw: unknown, checklist: readonly ChecklistItem[]): Reading[] {
  const list = (raw as { readings?: unknown } | null)?.readings;
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_READINGS).flatMap((entry) => {
    const parsed = readingSchema.safeParse(entry);
    if (!parsed.success) return [];
    const { inputKey, unit, amount } = parsed.data;
    const item = checklist.find((candidate) => candidate.key === inputKey);
    if (!item || convert(1, unit, unit, item.kind) === null) return [];
    return item.combine === "average" && amount <= 0 ? [] : [parsed.data];
  });
}
