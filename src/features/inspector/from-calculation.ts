import type { ReportedInput } from "./contracts.ts";
import { checklistFor, convert, unitsFor, type ChecklistItem, type UnitKind } from "./checklist.ts";
import { pathwayById } from "./pathways.ts";
import { programOf, type ProgramId } from "./programs.ts";

export const MJ_PER_MMBTU = 1055.05585262;
const MJ_PER_BTU = MJ_PER_MMBTU / 1e6;
export const LB_PER_KG = 2.20462262;

/** CIVanta's energy basis (LHV) per unit of fuel, in the unit it asks for production in. */
const MJ_PER_UNIT: Record<string, number> = {
  Ethanol: 80.53,
  Biodiesel: 126.13,
  "Renewable diesel": 131,
  "Sustainable aviation fuel": 135,
  "Renewable gas": 1055.06,
  Hydrogen: 120,
};
const MJ_PER_UNIT_BY_ID: Record<string, number> = {
  biomethanol: 57250 * MJ_PER_BTU,
  "e-methanol": 57250 * MJ_PER_BTU,
  "msw-methanol": 57250 * MJ_PER_BTU,
  "marine-b100": 119550 * MJ_PER_BTU,
  "marine-rd": 123710 * MJ_PER_BTU,
};

/** Megajoules in one unit of fuel, or null when CIVanta needs a measured heating value first. */
export function energyPerUnit(pathwayId: string, measuredLhv: number | null): number | null {
  return (
    MJ_PER_UNIT_BY_ID[pathwayId] ?? MJ_PER_UNIT[pathwayById(pathwayId)?.group ?? ""] ?? measuredLhv
  );
}

/** CIVanta counts fuels without a fixed heating value, and hydrogen, in kilograms. */
export const fuelUnit = (kind: UnitKind): string =>
  ({ volume: "gal", gas: "MMBtu (LHV)" })[kind as string] ?? "kg";

export interface CivantaCalculation {
  id: string;
  plant_name: string;
  pathway_id: string;
  ci: number;
  parts: Record<string, unknown>;
  inputs: Record<string, unknown>;
}

type Values = Record<string, unknown>;
type Known = Record<string, Partial<ReportedInput>>;

const finite = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

export function blankInputs(file: { pathwayId: string; program: ProgramId }): ReportedInput[] {
  return checklistFor(file).map((item) => ({
    key: item.key,
    reported: null,
    unit: unitsFor(item.kind)[0]!,
    ciShare: null,
  }));
}

/** CIVanta stores activity per MJ of fuel; evidence comes as period totals. */
function fromGeneric(
  { pathway_id: id, parts, inputs }: CivantaCalculation,
  checklist: readonly ChecklistItem[],
): Known {
  const generic = (inputs["generic"] ?? {}) as Values;
  const volume = finite(generic["volume"]);
  const perUnit = energyPerUnit(id, finite(generic["lhv"]));
  const megajoules = volume === null || perUnit === null ? null : volume * perUnit;
  const total = (perMj: unknown, scale: number) => {
    const value = finite(perMj);
    return value === null || megajoules === null ? null : (value * megajoules) / scale;
  };
  // Co-product allocation shrinks each stage's share by an amount this copy does not hold.
  const allocated = finite(parts["Co-product allocation adjustment"]);
  const share = (part: string) => (allocated ? null : finite(parts[part]));

  const fuel = checklist[0]!;
  const known: Known = {
    [fuel.key]: {
      reported: volume && convert(volume, fuelUnit(fuel.kind), unitsFor(fuel.kind)[0]!, fuel.kind),
    },
    natural_gas: {
      reported: total(generic["ng"], MJ_PER_MMBTU),
      unit: "MMBtu (LHV)",
      ciShare: share("Process heat"),
    },
    electricity: { reported: total(generic["kwh"], 1), ciShare: share("Electricity") },
  };
  const distance = checklist.find((item) => /^(corn|feedstock)_distance$/.test(item.key));
  const load = distance && checklist.find((item) => item.key === distance.weight?.key);
  // Several legs cannot be turned into one distance.
  const oneLeg = finite(generic["upKm1"]) === null;
  if (distance && load && oneLeg) {
    const pounds = total(generic["upMass0"] ?? generic["kg"], 1 / LB_PER_KG);
    const kilometres = finite(generic["upKm0"] ?? generic["km"]);
    known[load.key] = {
      reported: pounds && convert(pounds, "lb", unitsFor(load.kind)[0]!, load.kind),
    };
    known[distance.key] = {
      reported: kilometres && convert(kilometres, "km", "mi", "distance"),
    };
  }
  return known;
}

/** The dairy calculator already holds totals for its reporting period. */
function fromDairy({ inputs }: CivantaCalculation): Known {
  const dairy = (inputs["dairy"] ?? {}) as Values;
  const value = (key: string) => ({ reported: finite(dairy[key]) });
  return {
    fuel: value("injected"),
    cows: value("cows"),
    dry_cows: value("dry"),
    heifers: value("heifers"),
    natural_gas: value("naturalGas"),
    electricity: value("electricity"),
    raw_biogas: value("raw"),
    flared_gas: value("flare"),
    diesel: value("diesel"),
  };
}

/** Inputs CIVanta does not hold stay blank for the member to fill in. */
export function inputsFromCalculation(
  calculation: CivantaCalculation,
  program: ProgramId,
): ReportedInput[] {
  const file = { pathwayId: calculation.pathway_id, program };
  const known =
    calculation.pathway_id === "rng-dairy"
      ? fromDairy(calculation)
      : fromGeneric(calculation, checklistFor(file));
  const { acceptsCivantaCi } = programOf(program);
  return blankInputs(file).map((input) => {
    const match = { ...input, ...known[input.key] };
    return {
      ...match,
      reported: match.reported && Number(match.reported.toPrecision(7)),
      // A share only means something beside a CI on the same basis.
      ciShare: acceptsCivantaCi ? match.ciShare : null,
    };
  });
}
