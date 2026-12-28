import type { CheckStatus, InputCheck } from "./check.ts";

export const STATUS_LABELS: Record<CheckStatus, string> = {
  no_evidence: "No evidence",
  duplicate: "Duplicate",
  overlap: "Counted twice",
  outside_period: "Outside period",
  months_missing: "Month missing",
  unusual: "Unusual month",
  unweighted: "Needs quantities",
  mismatch: "Mismatch",
  wrong_unit: "Check unit",
  matches: "Matches",
};

export type Tone = "ok" | "warn" | "bad";

export function statusTone(check: InputCheck): Tone {
  if (check.resolved) return "ok";
  return check.status === "no_evidence" ? "bad" : "warn";
}

export const statusLabel = (check: InputCheck) =>
  check.resolved && check.status !== "matches"
    ? "Explained"
    : check.status === "matches" && check.reported === null
      ? "Complete"
      : `${STATUS_LABELS[check.status]}${check.issues.length > 1 ? ` +${check.issues.length - 1}` : ""}`;

export function formatNumber(value: number | null, digits?: number) {
  if (value === null) return "None";
  const places = digits ?? (Math.abs(value) >= 1000 ? 0 : 2);
  return value.toLocaleString("en-US", { maximumFractionDigits: places });
}

export function formatGap(gapPct: number | null) {
  if (gapPct === null) return "";
  const text = Math.abs(gapPct).toFixed(1);
  return text === "0.0" ? "0.0%" : `${gapPct < 0 ? "−" : "+"}${text}%`;
}

export function formatSigned(value: number) {
  const text = Math.abs(value).toFixed(2);
  return text === "0.00" ? text : `${value < 0 ? "−" : "+"}${text}`;
}

export function formatDate(date: string) {
  return new Date(`${date.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export const formatPeriod = (start: string, end: string) =>
  `${formatDate(start)} to ${formatDate(end)}`;

/** "Jan 2025" for a whole month, otherwise both dates. */
export function formatMonths(start: string, end: string) {
  const month = start.slice(0, 7);
  const next = new Date(Date.parse(`${end}T00:00:00Z`) + 86_400_000).toISOString();
  const whole = start.endsWith("-01") && end.startsWith(month) && next.slice(8, 10) === "01";
  return whole ? monthName(month, true) : formatPeriod(start, end);
}

export function monthName(month: string, withYear = false) {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", {
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
}

/** Plain sentences on everything found for an input. */
export function explainFinding(check: InputCheck): string {
  const sentences = (check.issues.length ? check.issues : [check.status]).map((status) =>
    explainIssue(check, status),
  );
  const split = check.proratedIds.length;
  if (split)
    sentences.push(
      `${split} ${split === 1 ? "bill crosses" : "bills cross"} the edge of the reporting period, so only the days inside it are counted.`,
    );
  return sentences.join(" ");
}

function explainIssue(check: InputCheck, status: CheckStatus): string {
  const missing = check.months.filter((month) => !month.covered);
  switch (status) {
    case "no_evidence":
      return "No document supports this value yet.";
    case "wrong_unit":
      return `${check.wrongUnitIds.length} ${check.wrongUnitIds.length === 1 ? "figure has a unit" : "figures have a unit"} that cannot be converted. Edit it in Evidence.`;
    case "duplicate":
      return `${check.duplicateIds.length} ${check.duplicateIds.length === 1 ? "reading repeats" : "readings repeat"} the same dates and amount as another. Remove the copy, or explain why both count.`;
    case "overlap":
      return `${check.overlapIds.length} ${check.overlapIds.length === 1 ? "figure covers" : "figures cover"} dates that shorter bills already cover, such as an annual total beside monthly bills. Remove one, or explain why both count.`;
    case "unusual":
      return `${check.months
        .filter((month) => month.unusual)
        .map((month) => monthName(month.month, true))
        .join(", ")} is far from the other months. Check for a wrong digit or unit.`;
    case "unweighted":
      return "The distances differ, so enter how much was hauled for each one. Until then this is a simple average.";
    case "outside_period":
      return `${check.outsideIds.length} ${check.outsideIds.length === 1 ? "reading falls" : "readings fall"} outside the reporting period and ${check.outsideIds.length === 1 ? "is" : "are"} not counted. Enter only the amount inside the period, or remove it.`;
    case "months_missing":
      return `No evidence covers ${monthRanges(missing.map(({ month }) => month))}.`;
    case "mismatch":
      return check.gapPct === null
        ? "The evidence shows activity, but the reported value is 0."
        : `The evidence is ${Math.abs(check.gapPct).toFixed(1)}% ${check.gapPct > 0 ? "higher" : "lower"} than the reported value.`;
    case "matches":
      return check.reported === null
        ? "Every month has evidence. No reported value has been entered to compare it with."
        : "The evidence supports the reported value.";
  }
}

/** "Jan 2025 to Jun 2025, Sept 2025" for months in order. */
function monthRanges(months: string[]) {
  const position = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7));
  const runs: string[][] = [];
  for (const month of months) {
    const run = runs.at(-1);
    if (run && position(month) === position(run.at(-1)!) + 1) run.push(month);
    else runs.push([month]);
  }
  return runs
    .map((run) =>
      (run.length > 1 ? [run[0]!, run.at(-1)!] : run)
        .map((month) => monthName(month, true))
        .join(" to "),
    )
    .join(", ");
}

/** Blank is "not entered yet"; anything unreadable becomes NaN and fails validation. */
export const parseNumber = (text: string) => {
  const cleaned = text
    .replace(/[,\s]/g, "")
    .replace(/^\((.+)\)$/, "-$1") // Accountants write credits in brackets.
    .replace("−", "-");
  return cleaned === "" ? null : /^-?\d*\.?\d+$/.test(cleaned) ? Number(cleaned) : Number.NaN;
};

/** "5 · power-statement-2025-h1.pdf", numbered as in the list of documents. */
export function documentName(documents: { id: string; name: string }[], id: string) {
  const index = documents.findIndex((document) => document.id === id);
  return `${index + 1} · ${documents[index]?.name}`;
}
