import { mustSettle, type InputCheck } from "./check.ts";
import type { InspectorDocument, InspectorFileDetail } from "./contracts.ts";

export const STEPS = ["setup", "evidence", "check", "pack"] as const;
export type Step = (typeof STEPS)[number];
export const STEP_LABELS: Record<Step, string> = {
  setup: "Setup",
  evidence: "Evidence",
  check: "Check",
  pack: "Verifier pack",
};

/** A document that AI has not read and nobody entered a figure from. */
export const needsWork = ({ records }: InspectorFileDetail, document: InspectorDocument) =>
  !document.nothingFound && !records.some((record) => record.documentId === document.id);

/**
 * The steps that let the next one open. The Excel file is the last one, so it is never here.
 * Check counts with a gap left open, such as a missing month: the Excel file is then a draft.
 */
export function finishedSteps(detail: InspectorFileDetail, checks: InputCheck[]): Step[] {
  const { documents, records } = detail;
  if (!records.length || documents.some((document) => needsWork(detail, document)))
    return ["setup"];
  return checks.some(mustSettle) ? ["setup", "evidence"] : ["setup", "evidence", "check"];
}

/** The unfinished step that keeps this one closed. */
export const blockedBy = (step: Step, finished: readonly Step[]) =>
  STEPS.slice(0, STEPS.indexOf(step)).find((earlier) => !finished.includes(earlier));
