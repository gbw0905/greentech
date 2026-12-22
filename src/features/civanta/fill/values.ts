/**
 * Turns the period totals on bills into the Calculator's inputs, which are mostly per MJ of fuel.
 * Plain arithmetic only: AI copies the figures, but it never works out a value here.
 */
import {
  checkInput,
  days,
  daysWithin,
  MAX_BILL_DAYS,
  toDay,
  type InputCheck,
} from "../../inspector/check.ts";
import { checklistFor, convert, unitsFor, type ChecklistItem } from "../../inspector/checklist.ts";
import type { InspectorRecord } from "../../inspector/contracts.ts";
import {
  energyPerUnit,
  fuelUnit,
  LB_PER_KG,
  MJ_PER_MMBTU,
} from "../../inspector/from-calculation.ts";

/** The Calculator has no program setting; this is the plain checklist without sales figures. */
export const PROGRAM = "lcfs";

export type FieldKey = "volume" | "ng" | "kwh" | "upKm0" | "upMass0" | "feedRate";
/** What the form holds now, by the Calculator's own field names. */
export type FormValues = Record<string, unknown>;
export interface Period {
  start: string;
  end: string;
}

export interface Proposal {
  field: FieldKey;
  label: string;
  unit: string;
  /** Null when the figures cannot give a value yet; `notes` says why. */
  value: number | null;
  /** The input's own figures, counted or not. */
  records: InspectorRecord[];
  notes: string[];
  /** For yearly production when some months have no record. */
  fullYear: { months: number; value: number } | null;
}

export interface Review {
  proposals: Proposal[];
  /** Why a figure does not count unless the member puts it back. */
  leftOut: Map<string, "Duplicate" | "Counted twice">;
  /** Figures dated outside the period, which never count. */
  outside: Set<string>;
  /** Figures that were read but have no field here, by name. */
  unused: string[];
  hasProduction: boolean;
}

/** These two have their own forms, with inputs that bills do not hold. */
export const canFill = (pathwayId: string) =>
  pathwayId !== "rng-dairy" && pathwayId !== "saf-ptl" && checklistOf(pathwayId).length > 0;

export const checklistOf = (pathwayId: string) => checklistFor({ pathwayId, program: PROGRAM });

export const needsHeatingValue = (pathwayId: string) => energyPerUnit(pathwayId, null) === null;

const number = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const round = (value: number, digits = 7) => Number(value.toPrecision(digits));
const DAY_MS = 86_400_000;
const iso = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

/** The dates of the production records, or of every record until there are some; a year at most. */
export function periodOf(pathwayId: string, records: InspectorRecord[]): Period | null {
  const fuel = checklistOf(pathwayId)[0]?.key;
  const production = records.filter((record) => record.inputKey === fuel);
  const dated = production.length ? production : records;
  if (!dated.length) return null;
  const end = dated.map((record) => record.periodEnd).sort()[dated.length - 1]!;
  const start = dated.map((record) => record.periodStart).sort()[0]!;
  const after = new Date((toDay(end) + 1) * DAY_MS);
  after.setUTCFullYear(after.getUTCFullYear() - 1);
  const yearBefore = after.toISOString().slice(0, 10);
  return { start: start < yearBefore ? yearBefore : start, end };
}

export function periodProblem({ start, end }: Period): string | null {
  const length = toDay(end) - toDay(start) + 1;
  if (!Number.isFinite(length)) return "Enter both dates.";
  if (length < 1) return "The period must end after it starts.";
  return length > 366 ? "The period can be one year at most." : null;
}

/** Copies, and figures whose dates are already covered by others, would count twice. */
function repeated(item: ChecklistItem, records: InspectorRecord[], period: Period) {
  const left = new Map<string, "Duplicate" | "Counted twice">();
  // An average does not add up, so a repeated distance does no harm.
  if (item.combine === "average") return left;
  const { duplicateIds, overlapIds } = checkInput(item, undefined, records, period);
  for (const id of duplicateIds) left.set(id, "Duplicate");
  const kept = records.filter(({ id, amount }) => !left.has(id) && amount > 0);
  for (const long of kept.filter(({ id }) => overlapIds.includes(id))) {
    const inside = kept.filter(
      (record) =>
        days(long) >= days(record) * 1.5 &&
        long.periodStart <= record.periodStart &&
        long.periodEnd >= record.periodEnd,
    );
    const covered = new Set(
      inside.flatMap((record) =>
        Array.from({ length: days(record) }, (_, day) => toDay(record.periodStart) + day),
      ),
    ).size;
    // Keep whichever says more: a full set of bills, or the total beside only a few of them.
    const extra = covered >= days(long) * 0.9 ? [long] : inside;
    for (const { id } of extra) left.set(id, "Counted twice");
  }
  return left;
}

const covered = (check: InputCheck) =>
  check.months.filter((month) => month.covered).map(({ month }) => month);

/** "Mar 2025, Sept 2025", or a count when there are too many to list. */
function listMonths(months: string[]) {
  if (months.length > 4) return `${months.length} months`;
  return months
    .map((month) =>
      new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", {
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }),
    )
    .join(", ");
}

export function reviewFigures({
  pathwayId,
  records,
  period,
  form,
  choices = {},
}: {
  pathwayId: string;
  records: InspectorRecord[];
  period: Period;
  form: FormValues;
  /** Figures the member put back or left out by hand. */
  choices?: Record<string, boolean>;
}): Review {
  const checklist = checklistOf(pathwayId);
  const fuel = checklist[0]!;
  const find = (pattern: RegExp) => checklist.find(({ key }) => pattern.test(key));
  const distance = find(/^(corn|feedstock)_distance$/);
  const load = distance && checklist.find(({ key }) => key === distance.weight?.key);
  // Ethanol bought by the gallon has no weight on its invoice.
  const weighed =
    load && convert(1, "lb", unitsFor(load.kind)[0]!, load.kind) !== null ? load : undefined;

  const leftOut = new Map<string, "Duplicate" | "Counted twice">();
  const outside = new Set<string>();
  const of = (item: ChecklistItem) => records.filter((record) => record.inputKey === item.key);
  for (const item of checklist)
    for (const [id, reason] of repeated(item, of(item), period)) leftOut.set(id, reason);
  const counted = records.filter(({ id }) => choices[id] ?? !leftOut.has(id));
  const check = (item: ChecklistItem) => {
    const result = checkInput(item, undefined, counted, period);
    for (const id of result.outsideIds) outside.add(id);
    return result;
  };

  const first = toDay(period.start);
  const last = toDay(period.end);
  /** The first and last day of a month, as far as the period reaches. */
  const edges = (month: string) => {
    const next = Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1);
    return [
      Math.max(first, toDay(`${month}-01`)),
      Math.min(last, Math.round(next / DAY_MS) - 1),
    ] as const;
  };
  /** What the figures say for these months only, split by days where a figure covers more. */
  const within = (item: ChecklistItem, months: string[]) => {
    let total = 0;
    let split = false;
    for (const record of counted.filter((entry) => entry.inputKey === item.key)) {
      const amount = convert(record.amount, record.unit, unitsFor(item.kind)[0]!, item.kind);
      if (amount === null) continue;
      const shared = months.reduce((sum, month) => sum + daysWithin(record, ...edges(month)), 0);
      total += (amount * shared) / days(record);
      if (shared > 0 && shared < days(record) && days(record) > MAX_BILL_DAYS) split = true;
    }
    return { total, split };
  };

  const production = check(fuel);
  const madeIn = covered(production);
  const perUnit = energyPerUnit(pathwayId, number(form["lhv"]));
  const fuelName = fuel.label.replace(/ (produced|injected)$/, "").toLowerCase();

  /** Activity per MJ of fuel, over the months that have both. */
  function perMj(item: ChecklistItem, unit: string, scale: number) {
    const own = check(item);
    const notes: string[] = [];
    if (own.evidence === null) return { value: null, notes: whyNothing(own) };
    if (production.evidence === null)
      return { value: null, notes: ["Add the fuel production first."] };
    if (perUnit === null || perUnit <= 0)
      return { value: null, notes: ["Enter the fuel's heating value first."] };
    const months = covered(own).filter((month) => madeIn.includes(month));
    let top = own.evidence;
    let bottom = production.evidence;
    if (months.length < production.months.length) {
      if (!months.length)
        return { value: null, notes: [`No month has both this and ${fuelName} production.`] };
      const [used, made] = [within(item, months), within(fuel, months)];
      top = used.total;
      bottom = made.total;
      const has = covered(own);
      const all = production.months.map(({ month }) => month);
      const gap = all.filter((month) => !has.includes(month));
      const unmade = all.filter((month) => !madeIn.includes(month));
      if (gap.length) notes.push(`No record for ${listMonths(gap)}.`);
      if (unmade.length) notes.push(`No ${fuelName} production for ${listMonths(unmade)}.`);
      notes.push(
        `Uses only the ${months.length === 1 ? "one month" : `${months.length} months`} with both this and production.`,
      );
      if (used.split || made.split) notes.push("Longer records were split by days.");
    }
    const amount = convert(top, unitsFor(item.kind)[0]!, unit, item.kind);
    const made = convert(bottom, unitsFor(fuel.kind)[0]!, fuelUnit(fuel.kind), fuel.kind);
    notes.push(...warnings(own));
    if (amount === null || !made || made < 0)
      return { value: null, notes: ["Production adds up to zero, so nothing can be divided."] };
    if (amount < 0) return { value: null, notes: ["The figures add up to less than zero."] };
    return { value: round((amount * scale) / (made * perUnit)), notes };
  }

  const proposals: Proposal[] = [];
  const add = (
    item: ChecklistItem | undefined,
    field: FieldKey,
    label: string,
    unit: string,
    work: (item: ChecklistItem) => Pick<Proposal, "value" | "notes"> & Partial<Proposal>,
  ) => {
    if (item && of(item).length)
      proposals.push({ field, label, unit, records: of(item), fullYear: null, ...work(item) });
  };

  add(fuel, "volume", "Annual fuel production", yearlyUnit(fuel), () => {
    const made =
      production.evidence &&
      convert(production.evidence, unitsFor(fuel.kind)[0]!, fuelUnit(fuel.kind), fuel.kind);
    if (!made || made < 0) return { value: null, notes: whyNothing(production) };
    const complete = madeIn.length === production.months.length && last - first + 1 >= 360;
    if (complete) return { value: round(made, 10), notes: warnings(production) };
    const months = madeIn.length;
    const length = madeIn.reduce((sum, month) => sum + edges(month)[1] - edges(month)[0] + 1, 0);
    const known = months < production.months.length ? within(fuel, madeIn).total : null;
    const base =
      known === null
        ? made
        : convert(known, unitsFor(fuel.kind)[0]!, fuelUnit(fuel.kind), fuel.kind)!;
    return {
      value: null,
      notes: [
        `These records cover ${months === 1 ? "1 month" : `${months} months`}, not a full year.`,
        ...warnings(production),
      ],
      fullYear: months ? { months, value: round((base / length) * 365) } : null,
    };
  });

  // Some published gas factors are per MJ HHV, and the activity has to match its factor.
  const basis = form["gasBasis"] === "HHV" && number(form["gasfactor"]) !== null ? "HHV" : "LHV";
  add(find(/^natural_gas$/), "ng", "Natural gas use", `MJ gas (${basis}) / MJ fuel`, (item) => {
    const result = perMj(item, `MMBtu (${basis})`, MJ_PER_MMBTU);
    if (result.value !== null)
      result.notes.push(
        basis === "HHV"
          ? "On an HHV basis, to match the gas factor in your form."
          : "On an LHV basis, so use an LHV gas factor.",
      );
    return result;
  });
  add(find(/^electricity$/), "kwh", "Grid electricity use", "kWh / MJ fuel", (item) =>
    perMj(item, "kWh", 1),
  );
  add(distance, "upKm0", "Feedstock transport distance", "km", (item) => {
    const own = check(item);
    const km = own.evidence && convert(own.evidence, "mi", "km", "distance");
    if (!km) return { value: null, notes: whyNothing(own) };
    const gap = own.months.filter((month) => !month.covered).map(({ month }) => month);
    return {
      value: round(km),
      notes: [
        ...(gap.length ? [`No record for ${listMonths(gap)}.`] : []),
        ...warnings(own),
        ...(form["upMode0"] === undefined ? ["Added as a truck leg."] : []),
        ...(number(form["upKm1"]) !== null ? ["Only transport leg 1 changes."] : []),
      ],
    };
  });
  const mass = (item: ChecklistItem) => perMj(item, "lb", 1 / LB_PER_KG);
  add(weighed, "upMass0", "Feedstock mass moved", "kg / MJ fuel", mass);
  if (form["upMethod"] === 2 || form["upMethod"] === 3)
    add(weighed, "feedRate", "Feedstock consumption", "kg / MJ fuel", mass);

  const placed = new Set(proposals.flatMap((entry) => entry.records.map(({ id }) => id)));
  return {
    proposals,
    leftOut,
    outside,
    unused: checklist
      .filter((item) => of(item).some(({ id }) => !placed.has(id)))
      .map(({ label }) => label),
    hasProduction: production.evidence !== null,
  };
}

const yearlyUnit = ({ kind }: ChecklistItem) =>
  ({ gal: "US gallons / year", kg: "kg / year" })[fuelUnit(kind)] ?? "MMBtu (LHV) / year";

function whyNothing(check: InputCheck): string[] {
  if (check.outsideIds.length) return ["Every figure is outside the period."];
  if (check.wrongUnitIds.length) return ["The unit cannot be converted."];
  return ["No figure is ticked."];
}

/** Worth a look, but nothing that stops the value. */
function warnings(check: InputCheck): string[] {
  const odd = check.months.filter((month) => month.unusual).map(({ month }) => month);
  return [
    ...(odd.length ? [`${listMonths(odd)} is far from the other months.`] : []),
    ...(check.issues.includes("unweighted")
      ? ["A simple average, because the loads are not all printed."]
      : []),
    ...(check.proratedIds.length ? ["Bills that cross the period's edge count by days."] : []),
  ];
}

/** What the Calculator will still ask for, by the names it uses. */
export function stillNeeded(
  pathwayId: string,
  form: FormValues,
  filled: Partial<Record<FieldKey | "lhv", number>>,
): string[] {
  const value = (key: string) => number(filled[key as FieldKey]) ?? number(form[key]);
  const missing = (key: string) => value(key) === null;
  const trucked = checklistOf(pathwayId).some(({ key }) => /^(corn|feedstock)_distance$/.test(key));
  const haul = trucked ? "" : " (0 if there is none)";
  const legacy = form["_mode"] === "legacy";
  const direct = legacy || !form["upMethod"] || form["upMethod"] === 1;
  return [
    ...(missing("volume") ? ["Annual fuel production"] : []),
    ...(needsHeatingValue(pathwayId) && missing("lhv") ? ["Fuel lower heating value"] : []),
    ...(direct && missing(legacy ? "fixed" : "upstream") ? ["Upstream emissions"] : []),
    ...(missing("upKm0") ? [`Feedstock transport distance${haul}`] : []),
    ...(missing("upMass0") ? [`Feedstock mass moved${haul}`] : []),
    ...(missing("upEf0") ? ["Transport emission factor"] : []),
    ...(missing("ng") ? ["Natural gas use (0 if there is none)"] : []),
    ...(value("ng") !== 0 && missing("gasfactor") ? ["Natural gas emission factor"] : []),
    ...(missing("kwh") ? ["Grid electricity use"] : []),
    ...(value("kwh") !== 0 && missing("grid") ? ["Grid emission intensity"] : []),
  ];
}

/** Every day from the first record to the last, for production typed in by hand. */
export function spanOf(records: InspectorRecord[]): Period | null {
  if (!records.length) return null;
  const starts = records.map((record) => toDay(record.periodStart));
  const ends = records.map((record) => toDay(record.periodEnd));
  return { start: iso(Math.min(...starts)), end: iso(Math.max(...ends)) };
}
