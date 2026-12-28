/** Which entries of CIVanta's factor library belong to the inputs of one verification file. */
import type { ChecklistItem } from "./checklist.ts";
import type { Pathway } from "./pathways.ts";

export interface FactorRow {
  group: string;
  item: string;
  value: number;
  unit: string;
  source: string;
  detail?: string;
}

/** The calculator's factor library and logo, which the browser loads and tests read from disk. */
export interface PackReference {
  factors: FactorRow[];
  /** The dairy model's electricity factors by region, in gCO₂e/kWh. */
  grids: Record<string, number>;
  logo?: Uint8Array | undefined;
}

const FEEDSTOCK_TERMS: Record<string, string> = {
  "Corn grain": "Corn grain",
  Sugarcane: "Sugarcane",
  "Sugar beet": "Sugar beet",
  "Wheat grain": "Wheat and other grains",
  "Sorghum grain": "Wheat and other grains",
  "Cassava starch": "Cassava",
  "Soybean oil": "Soybean oil",
  "Canola oil": "Canola / rapeseed oil",
  "Rapeseed oil (non-canola)": "Canola / rapeseed oil",
  "Palm oil": "Palm oil",
  "Palm oil / PFAD": "Palm oil",
  "Distillers corn oil": "Distillers corn oil",
  "Used cooking oil": "Used cooking oil",
  Tallow: "Tallow and animal fats",
  "Tallow / animal fats": "Tallow and animal fats",
  "Poultry fat": "Tallow and animal fats",
  "Corn stover": "Corn stover",
  "Forest residues": "Forest residue and slash",
  "Municipal solid waste": "Municipal solid waste (biogenic fraction)",
  "Landfill gas": "Landfill gas",
  "Dairy manure": "Dairy and swine manure",
  "Swine manure": "Dairy and swine manure",
  "Wastewater sludge": "Wastewater sludge",
  "Water + electricity": "Water and renewable power (electrolysis)",
  "Wind-powered water + electricity": "Water and renewable power (electrolysis)",
  "Solar-powered water + electricity": "Water and renewable power (electrolysis)",
};

type Match = (row: FactorRow) => boolean;
const starts =
  (...prefixes: string[]): Match =>
  (row) =>
    prefixes.some((prefix) => row.item.startsWith(prefix));
const named =
  (group: string, item: string): Match =>
  (row) =>
    row.group === group && row.item === item;
const coProduct = (item: string) => named("Co-product displacement credits", item);

const BY_INPUT: Record<string, Match> = {
  natural_gas: starts("Natural gas — "),
  electricity: (row) =>
    row.group === "Electricity grid intensity" || starts("Renewable / PPA electricity")(row),
  diesel: starts("Diesel (equipment and on-site)"),
  propane: starts("Propane / LPG"),
  hydrogen: starts("Hydrogen ("),
  denaturant: named("Background material and GWP factors", "Gasoline fuel"),
  methanol: named("Process chemicals and catalysts", "Methanol"),
  distillers_grains: coProduct("DDGS animal feed"),
  glycerin: coProduct("Crude glycerine"),
  naphtha: coProduct("Renewable naphtha"),
  lpg: coProduct("Co-produced LPG"),
};

/** The file's inputs that have a published factor, in the checklist's order. */
export function factorsFor(
  pathway: Pathway,
  checklist: readonly ChecklistItem[],
  factors: FactorRow[],
): { input: string; factor: FactorRow }[] {
  const term = FEEDSTOCK_TERMS[pathway.feedstock];
  const found: { input: string; factor: FactorRow }[] = [];
  const add = (input: string, match: Match) => {
    for (const factor of factors.filter(match)) found.push({ input, factor });
  };
  // The first input after the fuel is the feedstock.
  if (term && checklist[1]) add(checklist[1].label, named("Feedstock default terms", term));
  for (const item of checklist) {
    const match = BY_INPUT[item.key];
    if (match) add(item.label, match);
  }
  if (checklist.some((item) => item.kind === "distance"))
    add("Haul distances", (row) => row.group === "Transport modes");
  return found;
}
