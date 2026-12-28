/**
 * Adds up the evidence, and compares it with what the plant reported when that is known.
 * Plain arithmetic only: AI reads documents, but it never decides a result here.
 */
import { convert, unitsFor, type ChecklistItem } from "./checklist.ts";
import type { Explanation, InspectorRecord, ReportedInput } from "./contracts.ts";

export type CheckStatus =
  | "no_evidence"
  | "duplicate"
  | "overlap"
  | "outside_period"
  | "months_missing"
  | "unusual"
  | "unweighted"
  | "mismatch"
  | "wrong_unit"
  | "matches";

export interface MonthCoverage {
  /** YYYY-MM */
  month: string;
  covered: boolean;
  /** Far above or below the other months, as when a digit is added or lost. */
  unusual: boolean;
}

export interface InputCheck {
  key: string;
  label: string;
  unit: string;
  /** The first issue, or "matches" when there is none. */
  status: CheckStatus;
  /** Everything wrong with this input, most basic first. */
  issues: CheckStatus[];
  reported: number | null;
  /** Total or average of the records, in `unit`. */
  evidence: number | null;
  gapPct: number | null;
  months: MonthCoverage[];
  figures: number;
  /** Figures whose unit cannot be converted, so they do not count. */
  wrongUnitIds: string[];
  duplicateIds: string[];
  /** For each of those, the earlier record it repeats. */
  duplicateOf: Record<string, string>;
  outsideIds: string[];
  /** Records whose dates contain another record's, such as an annual total beside monthly bills. */
  overlapIds: string[];
  /** Bills counted only for their days inside the period. */
  proratedIds: string[];
  /** What each counted record adds, in `unit`. */
  counted: Record<string, number>;
  /** Estimated change in CI if the evidence is right and the reported value is not. */
  ciEffect: number | null;
  explanation: Explanation | null;
  /** True when nothing more is needed: it matches, or a current explanation covers every issue. */
  resolved: boolean;
}

/** Billing cycles rarely start on the 1st, so a few uncovered days do not make a month missing. */
const ALLOWED_GAP_DAYS = 3;
const DAY_MS = 86_400_000;
/** Longer records are summaries, whose days are too uneven to split at the period's edge. */
export const MAX_BILL_DAYS = 62;
/** A month this many times above or below the middle month is worth a second look. */
const UNUSUAL_FACTOR = 3;

export const toDay = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS);

export function periodMonths(start: string, end: string): string[] {
  const months: string[] = [];
  let year = Number(start.slice(0, 4));
  let month = Number(start.slice(5, 7));
  const last = end.slice(0, 7);
  for (;;) {
    const key = `${year}-${String(month).padStart(2, "0")}`;
    if (key > last) return months;
    months.push(key);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
}

export const days = (record: InspectorRecord) =>
  toDay(record.periodEnd) - toDay(record.periodStart) + 1;

/** Days a record shares with a span given in day numbers. */
export const daysWithin = (record: InspectorRecord, from: number, to: number) =>
  Math.max(
    0,
    Math.min(to, toDay(record.periodEnd)) - Math.max(from, toDay(record.periodStart)) + 1,
  );

function monthCoverage(
  records: InspectorRecord[],
  start: string,
  end: string,
): Omit<MonthCoverage, "unusual">[] {
  const first = toDay(start);
  const last = toDay(end);
  return periodMonths(start, end).map((month) => {
    const year = Number(month.slice(0, 4));
    const index = Number(month.slice(5, 7));
    const from = Math.max(first, toDay(`${month}-01`));
    const to = Math.min(last, Math.round(Date.UTC(year, index, 1) / DAY_MS) - 1);
    let missing = 0;
    for (let day = from; day <= to; day += 1) {
      if (!records.some((r) => toDay(r.periodStart) <= day && day <= toDay(r.periodEnd)))
        missing += 1;
    }
    // A period can begin or end mid-month; never accept a month with no covered day at all.
    return { month, covered: missing <= ALLOWED_GAP_DAYS && missing < to - from + 1 };
  });
}

/** Each repeated record's id, with the id of the earlier record it repeats. */
function findDuplicates(
  records: InspectorRecord[],
  amounts: Map<string, number>,
): Record<string, string> {
  const seen = new Map<string, string>();
  const duplicates: Record<string, string> = {};
  for (const record of records) {
    const key = [record.periodStart, record.periodEnd, amounts.get(record.id)!.toPrecision(9)].join(
      "|",
    );
    const first = seen.get(key);
    if (first) duplicates[record.id] = first;
    else seen.set(key, record.id);
  }
  return duplicates;
}

/** A longer record that contains a shorter one probably already includes it. */
function findOverlaps(records: InspectorRecord[]): string[] {
  const usage = records.filter((record) => record.amount > 0);
  return usage
    .filter((long) =>
      usage.some(
        (short) =>
          days(long) >= days(short) * 1.5 &&
          long.periodStart <= short.periodStart &&
          long.periodEnd >= short.periodEnd,
      ),
    )
    .map((record) => record.id);
}

/** Compares each covered month's daily use with the middle month's. */
function findUnusualMonths(
  records: InspectorRecord[],
  amounts: Map<string, number>,
  months: { month: string; covered: boolean }[],
  period: { start: string; end: string },
): Set<string> {
  const rates = months
    .filter((month) => month.covered)
    .map(({ month }) => {
      const next = Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1);
      const from = Math.max(toDay(period.start), toDay(`${month}-01`));
      const to = Math.min(toDay(period.end), Math.round(next / DAY_MS) - 1);
      const total = records.reduce(
        (sum, record) =>
          sum + (amounts.get(record.id)! * daysWithin(record, from, to)) / days(record),
        0,
      );
      return { month, rate: total / (to - from + 1) };
    });
  // With fewer months there is no "usual" to compare with.
  if (rates.length < 4) return new Set();
  const sorted = rates.map(({ rate }) => rate).sort((a, b) => a - b);
  const middle = sorted[Math.floor(sorted.length / 2)]!;
  return new Set(
    rates
      .filter(({ rate }) => rate > middle * UNUSUAL_FACTOR || rate < middle / UNUSUAL_FACTOR)
      .map(({ month }) => month),
  );
}

/** How much was hauled: entered by hand, or on the same document for the same dates. */
function hauledAmount(
  record: InspectorRecord,
  weight: NonNullable<ChecklistItem["weight"]>,
  distances: InspectorRecord[],
  allRecords: InspectorRecord[],
): number | null {
  if (record.hauled) return record.hauled;
  const beside = (other: InspectorRecord) =>
    other.documentId === record.documentId &&
    other.periodStart === record.periodStart &&
    other.periodEnd === record.periodEnd;
  const loads = allRecords.filter((other) => other.inputKey === weight.key && beside(other));
  if (loads.length !== 1 || distances.filter(beside).length !== 1) return null;
  const amount = convert(loads[0]!.amount, loads[0]!.unit, weight.unit, weight.kind);
  return amount !== null && amount > 0 ? amount : null;
}

/** Changes whenever the finding changes, so an old explanation cannot cover a new problem. */
export function findingFingerprint(check: Pick<InputCheck, "issues" | "reported" | "evidence">) {
  const figure = (value: number | null) => (value === null ? "-" : value.toPrecision(9));
  return [check.issues.join("+"), figure(check.reported), figure(check.evidence)].join("|");
}

export function checkInput(
  item: ChecklistItem,
  input: ReportedInput | undefined,
  allRecords: InspectorRecord[],
  period: { start: string; end: string },
  explanation: Explanation | null = null,
): InputCheck {
  const records = allRecords.filter((record) => record.inputKey === item.key);
  const reported = input?.reported ?? null;
  // A file saved before this input was added has no unit for it.
  const unit = input?.unit ?? unitsFor(item.kind)[0]!;
  const adds = item.combine === "sum";

  const amounts = new Map<string, number>();
  const usable: InspectorRecord[] = [];
  const wrongUnitIds: string[] = [];
  for (const record of records) {
    const amount = convert(record.amount, record.unit, unit, item.kind);
    if (amount !== null) {
      usable.push(record);
      amounts.set(record.id, amount);
    } else wrongUnitIds.push(record.id);
  }

  const first = toDay(period.start);
  const last = toDay(period.end);
  const inside = usable.filter((record) => {
    const shared = daysWithin(record, first, last);
    return shared === days(record) || (shared > 0 && days(record) <= MAX_BILL_DAYS);
  });
  const share = (record: InspectorRecord) => daysWithin(record, first, last) / days(record);
  const proratedIds = inside.filter((record) => share(record) < 1).map((record) => record.id);
  const outsideIds = usable.filter((r) => !inside.includes(r)).map((r) => r.id);
  const duplicateOf = findDuplicates(inside, amounts);
  const duplicateIds = Object.keys(duplicateOf);
  const overlapIds = adds ? findOverlaps(inside) : [];
  const covering = monthCoverage(
    inside.filter((record) => record.amount >= 0),
    period.start,
    period.end,
  );
  const unusual = adds ? findUnusualMonths(inside, amounts, covering, period) : new Set<string>();
  const months = covering.map((month) => ({ ...month, unusual: unusual.has(month.month) }));

  let evidence: number | null = null;
  let unweighted = false;
  const counted: Record<string, number> = {};
  if (inside.length && adds) {
    evidence = 0;
    for (const record of inside) {
      const amount = amounts.get(record.id)! * share(record);
      counted[record.id] = amount;
      evidence += amount;
    }
  } else if (inside.length) {
    const hauled = inside.map((record) =>
      // Without a load to weigh by, a longer record says more about the average.
      item.weight ? hauledAmount(record, item.weight, inside, allRecords) : days(record),
    );
    const values = inside.map((record) => amounts.get(record.id)!);
    const known = hauled.every((amount) => amount !== null);
    unweighted = !known && values.some((value) => Math.abs(value - values[0]!) > 1e-9);
    const weights = inside.map((record, index) => (known ? hauled[index]! * share(record) : 1));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    evidence = values.reduce((sum, value, index) => sum + value * weights[index]!, 0) / total;
    inside.forEach((record, index) => (counted[record.id] = values[index]!));
  }

  let gapPct: number | null = null;
  if (evidence !== null && reported !== null) {
    if (reported !== 0) gapPct = ((evidence - reported) / reported) * 100;
    else if (evidence === 0) gapPct = 0;
  }
  const withinTolerance = gapPct !== null && Math.abs(gapPct) <= item.tolerancePct;

  const issues: CheckStatus[] = [];
  if (!usable.length) issues.push(wrongUnitIds.length ? "wrong_unit" : "no_evidence");
  else {
    if (duplicateIds.length) issues.push("duplicate");
    if (overlapIds.length) issues.push("overlap");
    if (outsideIds.length) issues.push("outside_period");
    if (months.some((month) => !month.covered)) issues.push("months_missing");
    if (unusual.size) issues.push("unusual");
    if (unweighted) issues.push("unweighted");
    if (reported !== null && evidence !== null && !withinTolerance) issues.push("mismatch");
    if (wrongUnitIds.length) issues.push("wrong_unit");
  }
  const status = issues[0] ?? "matches";

  const ciShare = input?.ciShare ?? null;
  const ciEffect =
    ciShare !== null && gapPct !== null && issues.length ? (ciShare * gapPct) / 100 : null;

  const fingerprint = findingFingerprint({ issues, reported, evidence });
  const current =
    explanation?.fingerprint === fingerprint && explanation.text.trim() ? explanation : null;
  return {
    key: item.key,
    label: item.label,
    unit,
    status,
    issues,
    reported,
    evidence,
    gapPct,
    months,
    figures: usable.length,
    wrongUnitIds,
    duplicateIds,
    duplicateOf,
    outsideIds,
    overlapIds,
    proratedIds,
    counted,
    ciEffect,
    explanation: current,
    resolved: !issues.length || (current !== null && canExplain({ issues })),
  };
}

/** A figure left out for its unit has to be fixed, not explained away. */
export function canExplain({ issues }: Pick<InputCheck, "issues">) {
  return issues.length > 0 && !issues.includes("wrong_unit");
}

/** An open issue that can make the total itself wrong, not just incomplete. */
export function mustSettle({ resolved, issues }: Pick<InputCheck, "resolved" | "issues">) {
  return (
    !resolved &&
    issues.some((issue) => issue === "duplicate" || issue === "overlap" || issue === "wrong_unit")
  );
}

export function checkFile(
  checklist: readonly ChecklistItem[],
  file: {
    inputs: ReportedInput[];
    explanations: Record<string, Explanation>;
    periodStart: string;
    periodEnd: string;
  },
  records: InspectorRecord[],
): InputCheck[] {
  const used = ({ key, optional }: ChecklistItem) =>
    !optional ||
    records.some((record) => record.inputKey === key) ||
    file.inputs.some((input) => input.key === key && input.reported !== null);
  return checklist.filter(used).map((item) =>
    checkInput(
      item,
      file.inputs.find((input) => input.key === item.key),
      records,
      { start: file.periodStart, end: file.periodEnd },
      file.explanations[item.key] ?? null,
    ),
  );
}

export function summarize(checks: InputCheck[]) {
  return {
    total: checks.length,
    withEvidence: checks.filter((check) => check.figures > 0).length,
    open: checks.filter((check) => !check.resolved),
  };
}

/**
 * LCFS material misstatement of operational CI, 17 CCR 95481(a): more than 5% of
 * the reported CI or 2 gCO2e/MJ, whichever absolute value is greater.
 */
export function lcfsCiLimit(reportedCi: number) {
  return Math.max(Math.abs(reportedCi) * 0.05, 2);
}
