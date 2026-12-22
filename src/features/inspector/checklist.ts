/** What a verification file has to prove, and the units its evidence may use. */
import { pathwayById, type Pathway } from "./pathways.ts";
import type { ProgramId } from "./programs.ts";

const LB_PER_SHORT_TON = 2000;
const LB_PER_TONNE = 2204.62262;
const LITRES_PER_GALLON = 3.785411784;
const CUBIC_FEET_PER_CUBIC_METRE = 35.3146667;
/** GREET natural gas heating values, Btu per standard cubic foot. */
const GAS_HHV_PER_LHV = 1089 / 983;
/** Hydrogen at 60 °F and 1 atm. */
const KG_HYDROGEN_PER_MMSCF = 2414;

const POUNDS = {
  lb: 1,
  "short ton": LB_PER_SHORT_TON,
  tonne: LB_PER_TONNE,
  kg: LB_PER_TONNE / 1000,
};

/** The same masses with another unit first, which makes it the default. */
function massIn(first: keyof typeof POUNDS): Record<string, number> {
  const scaled = Object.entries(POUNDS).map(([unit, lb]) => [unit, lb / POUNDS[first]] as const);
  return Object.fromEntries(scaled.sort(([a], [b]) => Number(b === first) - Number(a === first)));
}
const bushels = (pounds: number) => ({
  bu: 1,
  lb: 1 / pounds,
  "short ton": LB_PER_SHORT_TON / pounds,
  tonne: LB_PER_TONNE / pounds,
});

/** Each entry converts one of that unit into the first unit in the list. */
const UNITS = {
  gas: {
    "MMBtu (HHV)": 1,
    "MMBtu (LHV)": GAS_HHV_PER_LHV,
    Dth: 1,
    therm: 0.1,
  },
  power: { kWh: 1, MWh: 1000 },
  volume: { gal: 1, L: 1 / LITRES_PER_GALLON },
  /** Corn and sorghum, 56 lb to the bushel. */
  corn: bushels(56),
  wheat: bushels(60),
  mass: massIn("short ton"),
  pounds: massIn("lb"),
  tonnes: massIn("tonne"),
  kilograms: massIn("kg"),
  hydrogen: { ...massIn("kg"), MMscf: KG_HYDROGEN_PER_MMSCF },
  gas_volume: { scf: 1, Mscf: 1000, MMscf: 1e6, "m³": CUBIC_FEET_PER_CUBIC_METRE },
  head: { head: 1 },
  distance: { mi: 1, km: 1 / 1.609344 },
} satisfies Record<string, Record<string, number>>;

export type UnitKind = keyof typeof UNITS;

export interface ChecklistItem {
  key: string;
  label: string;
  kind: UnitKind;
  /** How several records combine into the figure that is compared. */
  combine: "sum" | "average";
  /** Largest gap, in percent, still shown as a match. */
  tolerancePct: number;
  evidence: string;
  /** An average is weighted by how much of this input each distance carried. */
  weight?: { key: string; unit: string; kind: UnitKind };
  /** Not every plant has it, so it is checked only once something is recorded or reported. */
  optional?: true;
}

const item = (key: string, label: string, kind: UnitKind, evidence: string): ChecklistItem => ({
  key,
  label,
  kind,
  evidence,
  combine: "sum",
  tolerancePct: 1,
});
const optional = (entry: ChecklistItem): ChecklistItem => ({ ...entry, optional: true });
const haul = (
  key: string,
  label: string,
  evidence: string,
  load: ChecklistItem,
): ChecklistItem => ({
  ...item(key, label, "distance", evidence),
  combine: "average",
  weight: { key: load.key, unit: unitsFor(load.kind)[0]!, kind: load.kind },
  tolerancePct: 5,
});
/** An average number of animals over the period. */
const animals = (key: string, label: string): ChecklistItem => ({
  ...item(key, label, "head", "Monthly herd records"),
  combine: "average",
});

const FUELS: Record<string, [label: string, kind: UnitKind]> = {
  Ethanol: ["Ethanol", "volume"],
  Biodiesel: ["Biodiesel", "volume"],
  "Renewable diesel": ["Renewable diesel", "volume"],
  "Sustainable aviation fuel": ["Aviation fuel", "volume"],
  "Renewable gas": ["Renewable gas", "gas"],
  Hydrogen: ["Hydrogen", "hydrogen"],
};
/** Fuels whose group does not say what is made. */
const OTHER_FUELS: Record<string, [label: string, kind: UnitKind]> = {
  biomethanol: ["Methanol", "volume"],
  "e-methanol": ["Methanol", "volume"],
  "msw-methanol": ["Methanol", "volume"],
  rlpg: ["Renewable LPG", "kilograms"],
  "marine-b100": ["Marine biofuel", "volume"],
  "marine-rd": ["Marine renewable diesel", "volume"],
  biobutanol: ["Biobutanol", "kilograms"],
  "pyrolysis-oil": ["Pyrolysis oil", "kilograms"],
  "wood-pellets": ["Wood pellets", "tonnes"],
  "torrefied-pellets": ["Torrefied pellets", "tonnes"],
  "ag-briquettes": ["Briquettes", "tonnes"],
};

const NATURAL_GAS = item("natural_gas", "Natural gas", "gas", "Gas utility bills");
const ELECTRICITY = item("electricity", "Electricity", "power", "Power utility bills");
const DISTILLERS_GRAINS = item(
  "distillers_grains",
  "Distillers grains sold",
  "mass",
  "Co-product sales invoices",
);
const DENATURANT = item("denaturant", "Denaturant", "volume", "Denaturant purchase invoices");
const STORED_CO2 = item("stored_co2", "CO₂ stored", "tonnes", "Injection or CO₂ delivery meters");
const HYDROGEN = item("hydrogen", "Hydrogen bought", "hydrogen", "Hydrogen supplier invoices");
const RAW_BIOGAS = item(
  "raw_biogas",
  "Raw biogas produced",
  "gas_volume",
  "Gas flow meter records",
);
const EXPORTED_POWER = optional(
  item("exported_power", "Electricity sold", "power", "Power sales statements"),
);
const OTHER_ENERGY = [
  optional(item("diesel", "Diesel bought", "volume", "Diesel purchase invoices")),
  optional(item("propane", "Propane bought", "volume", "Propane purchase invoices")),
];

const isGrain = (feedstock: string) => / grain$/.test(feedstock);

function fuelItem({ id, group }: Pathway): ChecklistItem {
  const [name, kind] = OTHER_FUELS[id] ?? FUELS[group]!;
  return group === "Renewable gas"
    ? item("fuel", "Renewable gas injected", kind, "Pipeline injection meter statements")
    : item(
        group === "Ethanol" ? "ethanol" : "fuel",
        `${name} produced`,
        kind,
        "Monthly production records",
      );
}

/** What the plant turns into fuel. The first one is the load behind the feedstock distance. */
function feedstockItems({ id, group, feedstock, technology }: Pathway): ChecklistItem[] {
  const received = (kind: UnitKind, evidence: string) => [
    item("feedstock", `${feedstock} received`, kind, evidence),
  ];
  if (feedstock === "Corn grain")
    return [item("corn", "Corn received", "corn", "Scale tickets or grower settlements")];
  if (feedstock === "Sorghum grain") return received("corn", "Scale tickets or grower settlements");
  if (feedstock === "Wheat grain") return received("wheat", "Scale tickets or grower settlements");
  if (id === "rng-dairy")
    return [
      animals("cows", "Milking cows"),
      optional(animals("dry_cows", "Dry cows")),
      optional(animals("heifers", "Heifers")),
    ];
  if (id === "rng-swine") return [animals("pigs", "Pigs on site")];
  if (id === "rng-codigestion")
    return [
      item("feedstock", "Food waste received", "mass", "Scale tickets"),
      optional(animals("cows", "Animals supplying manure")),
    ];
  if (id === "rng-landfill")
    return [item("feedstock", "Landfill gas collected", "gas_volume", "Gas flow meter records")];
  if (id === "rng-wastewater")
    return [item("feedstock", "Sludge treated", "mass", "Plant operating records")];
  if (feedstock === "Industrial waste gas")
    return [item("feedstock", "Waste gas used", "gas_volume", "Gas flow meter records")];
  if (feedstock === "Renewable natural gas")
    return [item("feedstock", "Renewable natural gas bought", "gas", "Supplier invoices")];
  // Its natural gas and electricity items already hold all of it.
  if (feedstock === "Natural gas" || technology === "Electrolysis") return [];
  if (feedstock.includes("captured CO₂"))
    return [
      item("feedstock", "Hydrogen used", "hydrogen", "Hydrogen meters or supplier invoices"),
      item("captured_co2", "Captured CO₂ used", "tonnes", "CO₂ meters or supplier invoices"),
    ];
  if (technology === "Alcohol-to-jet") {
    const name = /ethanol/i.test(feedstock) ? feedstock : `${feedstock} ethanol`;
    return [item("feedstock", `${name} received`, "volume", "Purchase invoices")];
  }
  if (/HEFA|FAME/.test(technology) || group === "Biodiesel")
    return received("pounds", "Scale tickets or purchase invoices");
  return received("mass", "Scale tickets or purchase invoices");
}

/** Materials and co-products that belong to the process. */
function processItems({ id, group, feedstock, technology }: Pathway): ChecklistItem[] {
  if (group === "Ethanol")
    return [
      ...(isGrain(feedstock) ? [DISTILLERS_GRAINS] : []),
      isGrain(feedstock) ? DENATURANT : optional(DENATURANT),
      ...(technology.endsWith("CCS") ? [STORED_CO2] : []),
      ...(isGrain(feedstock) ? [] : [EXPORTED_POWER]),
    ];
  if (technology.includes("FAME"))
    return [
      item("methanol", "Methanol used", "volume", "Methanol purchase invoices"),
      item("glycerin", "Glycerin sold", "pounds", "Co-product sales invoices"),
    ];
  if (technology.includes("HEFA"))
    return [
      // Some plants make it on site from natural gas, which is already counted.
      optional(HYDROGEN),
      optional(item("naphtha", "Renewable naphtha sold", "volume", "Co-product sales invoices")),
      ...(id === "rlpg"
        ? []
        : [optional(item("lpg", "Renewable propane sold", "volume", "Co-product sales invoices"))]),
    ];
  if (technology === "Alcohol-to-jet") return [optional(HYDROGEN)];
  if (group === "Renewable gas")
    return [
      ...(feedstock === "Landfill gas" ? [] : [RAW_BIOGAS]),
      optional(item("flared_gas", "Gas flared", "gas_volume", "Flare meter records")),
    ];
  if (technology.endsWith("CCS")) return [STORED_CO2];
  return /Fischer|Gasification|pyrolysis/.test(technology) ? [EXPORTED_POWER] : [];
}

function haulItems(pathway: Pathway, fuel: ChecklistItem, load?: ChecklistItem): ChecklistItem[] {
  const name = load?.key === "corn" ? "Corn" : "Feedstock";
  // Gas arrives by pipe, animals and sludge are already on site.
  const trucked =
    load &&
    !["head", "gas", "gas_volume", "hydrogen"].includes(load.kind) &&
    pathway.id !== "rng-wastewater";
  const fuelName = fuel.label.replace(/ (produced|injected)$/, "");
  const delivery = haul(
    fuel.key === "ethanol" ? "ethanol_distance" : "fuel_distance",
    `${fuelName} haul distance`,
    fuel.kind === "gas" ? "Pipeline or trucking records" : "Bills of lading",
    fuel,
  );
  return [
    ...(trucked
      ? [
          haul(
            load.key === "corn" ? "corn_distance" : "feedstock_distance",
            `${name} haul distance`,
            "Haul tickets",
            load,
          ),
        ]
      : []),
    fuel.kind === "gas" ? optional(delivery) : delivery,
  ];
}

function buildChecklist(pathway: Pathway, program: ProgramId): ChecklistItem[] {
  const fuel = fuelItem(pathway);
  const feedstocks = feedstockItems(pathway);
  const needsGas =
    pathway.usesGas ||
    pathway.feedstock === "Natural gas" ||
    /FAME|HEFA|Alcohol-to-jet/.test(pathway.technology);
  return [
    fuel,
    ...feedstocks,
    needsGas ? NATURAL_GAS : optional(NATURAL_GAS),
    ELECTRICITY,
    ...processItems(pathway),
    ...haulItems(pathway, fuel, feedstocks[0]),
    ...OTHER_ENERGY,
    // The 45Z credit is paid on the fuel sold, not on what was made.
    ...(program === "45z"
      ? [
          item(
            "fuel_sold",
            `${fuel.label.replace(/ (produced|injected)$/, "")} sold in qualified sales`,
            fuel.kind,
            "Sales invoices",
          ),
        ]
      : []),
  ];
}

const built = new Map<string, readonly ChecklistItem[]>();

/** Everything a file for this pathway and program can hold evidence for; empty when unknown. */
export function checklistFor(file: {
  pathwayId: string;
  program: ProgramId;
}): readonly ChecklistItem[] {
  const key = `${file.pathwayId} ${file.program}`;
  const known = built.get(key);
  if (known) return known;
  const pathway = pathwayById(file.pathwayId);
  const list = pathway ? buildChecklist(pathway, file.program) : [];
  if (pathway) built.set(key, list);
  return list;
}

/** The catalogue names newer pathways only by group and feedstock, so this says more. */
export function pathwayLabel(pathwayId: string): string {
  const pathway = pathwayById(pathwayId);
  if (!pathway) return pathwayId;
  const { id, name, group, feedstock, technology } = pathway;
  if (name !== `${group}, ${feedstock}`) return name;
  const fuel = OTHER_FUELS[id]?.[0] ?? group;
  const source = feedstock[0]!.toLowerCase() + feedstock.slice(1);
  // Ethanol, biodiesel and renewable diesel have one usual process per feedstock.
  const process = /^(Hydrogen|Sustainable|Other)/.test(group) ? `, ${technology}` : "";
  return `${fuel}, ${source}${process}`;
}

/** Which of these figures still mean the same after the file's checklist changes. */
export function keepsMeaning(
  inputKey: string,
  before: readonly ChecklistItem[],
  after: readonly ChecklistItem[],
): boolean {
  const label = (list: readonly ChecklistItem[]) =>
    list.find((entry) => entry.key === inputKey)?.label;
  return label(after) !== undefined && label(before) === label(after);
}

export function unitsFor(kind: UnitKind): string[] {
  return Object.keys(UNITS[kind]);
}

/** Converts between two units of the same kind; null when either unit does not belong to it. */
export function convert(amount: number, from: string, to: string, kind: UnitKind): number | null {
  const table: Record<string, number> = UNITS[kind];
  if (!Object.hasOwn(table, from) || !Object.hasOwn(table, to)) return null;
  return (amount * table[from]!) / table[to]!;
}
