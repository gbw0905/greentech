/** The calculator's eight lifecycle stages, in its order, with the inputs that belong to each. */
export const STAGES: readonly { title: string; keys: readonly string[] }[] = [
  { title: "Production", keys: ["ethanol", "fuel", "fuel_sold", "raw_biogas"] },
  {
    title: "Upstream inventory",
    keys: ["corn", "feedstock", "captured_co2", "cows", "dry_cows", "heifers", "pigs"],
  },
  { title: "Feedstock transport", keys: ["corn_distance", "feedstock_distance"] },
  { title: "Process energy", keys: ["natural_gas", "electricity", "diesel", "propane"] },
  {
    title: "Chemicals & fugitives",
    keys: ["denaturant", "methanol", "hydrogen", "flared_gas", "stored_co2"],
  },
  {
    title: "Co-product allocation",
    keys: ["distillers_grains", "glycerin", "naphtha", "lpg", "exported_power"],
  },
  { title: "Fuel distribution", keys: ["ethanol_distance", "fuel_distance"] },
  // Inspector asks for no records of how the fuel is burned.
  { title: "End use", keys: [] },
];
