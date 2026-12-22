import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import {
  canFill,
  checklistOf,
  needsHeatingValue,
  periodOf,
  periodProblem,
  reviewFigures,
  stillNeeded,
} from "../src/features/civanta/fill/values.ts";
import {
  energyPerUnit,
  inputsFromCalculation,
} from "../src/features/inspector/from-calculation.ts";
import { PATHWAYS } from "../src/features/inspector/pathways.ts";

const year = { start: "2025-01-01", end: "2025-12-31" };
let nextId = 0;
const record = (inputKey, amount, unit, periodStart, periodEnd, extra = {}) => ({
  id: `r${++nextId}`,
  documentId: "d",
  inputKey,
  amount,
  unit,
  periodStart,
  periodEnd,
  location: "",
  sourceText: "",
  origin: "ai",
  ...extra,
});
const month = (number) => `2025-${String(number).padStart(2, "0")}`;
const lastDay = (number) => new Date(Date.UTC(2025, number, 0)).toISOString().slice(0, 10);
const monthly = (key, amount, unit, from = 1, to = 12) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index).map((number) =>
    record(key, amount, unit, `${month(number)}-01`, lastDay(number)),
  );
const near = (actual, expected, message) =>
  assert.ok(Math.abs(actual / expected - 1) < 1e-5, `${message}: ${actual} is not ${expected}`);
const review = (records, extra = {}) =>
  reviewFigures({ pathwayId: "ethanol-corn", records, period: year, form: {}, ...extra });
const row = (result, field) => result.proposals.find((entry) => entry.field === field);
const MJ = 80.53;

const examples = JSON.parse(readFileSync("tests/fixtures/inspector-examples.json", "utf8"));
const plant = examples.documents.flatMap(({ name, figures }) =>
  figures.map(({ inputKey, amount, unit, periodStart, periodEnd, ...rest }) =>
    record(inputKey, amount, unit, periodStart, periodEnd, { ...rest, documentId: name }),
  ),
);

test("the energy per unit of fuel is the Calculator's own", () => {
  const source = readFileSync("public/civanta-workspace/calculator.js", "utf8");
  const from = source.indexOf("const standardFuelSource");
  const code = source.slice(from, source.indexOf("function usesMeasuredLhv", from));
  const basis = vm.runInNewContext(`const generic = { lhv: 20 };\n${code}\nproductionBasis`);
  const catalog = JSON.parse(source.slice(source.indexOf("["), source.indexOf("];") + 1));
  for (const path of catalog) near(energyPerUnit(path.id, 20), basis(path).energy, path.id);
});

test("a calculation turned into bills comes back as the same inputs", () => {
  const generic = { volume: 2e6, ng: 0.31, kwh: 0.012, lhv: 18, upKm0: 120, upMass0: 0.07 };
  let tested = 0;
  for (const { id } of PATHWAYS.filter((path) => canFill(path.id))) {
    const inputs = inputsFromCalculation(
      { id: "x", plant_name: "", pathway_id: id, ci: 1, parts: {}, inputs: { generic } },
      "lcfs",
    );
    const records = inputs
      .filter((input) => input.reported)
      .map((input) => record(input.key, input.reported, input.unit, year.start, year.end));
    const result = reviewFigures({ pathwayId: id, records, period: year, form: { lhv: 18 } });
    for (const { field, value } of result.proposals) near(value, generic[field], `${id} ${field}`);
    for (const field of ["volume", "ng", "kwh"]) assert.ok(row(result, field), `${id} ${field}`);
    tested += 1;
  }
  assert.equal(tested, PATHWAYS.length - 2);
  assert.equal(canFill("rng-dairy"), false);
  assert.equal(canFill("saf-ptl"), false);
});

test("the example plant: a missing month is matched and a repeated bill is left out", () => {
  assert.deepEqual(periodOf("ethanol-corn", plant), year);
  const result = review(plant);
  assert.equal(row(result, "volume").value, 62016814);
  near(row(result, "ng").value, 0.3059059, "ng");
  assert.match(row(result, "ng").notes.join(" "), /No record for Sept? 2025.*11 months/);
  near(row(result, "kwh").value, 0.00868461, "kwh");
  near(row(result, "upMass0").value, 0.1063579, "kg");
  near(row(result, "upKm0").value, 50.89983, "km");
  assert.deepEqual([...result.leftOut.values()], ["Duplicate"]);
  assert.deepEqual(result.unused, [
    "Distillers grains sold",
    "Denaturant",
    "Ethanol haul distance",
  ]);
  // Put back by hand, the copy counts.
  const [copy] = result.leftOut.keys();
  near(row(review(plant, { choices: { [copy]: true } }), "kwh").value, 0.009416977, "with copy");
});

test("nothing per MJ is worked out without production", () => {
  const result = review(monthly("electricity", 100, "MWh"));
  assert.equal(result.hasProduction, false);
  assert.equal(row(result, "kwh").value, null);
  assert.match(row(result, "kwh").notes[0], /fuel production first/);
});

test("part of a year is not scaled up unless asked", () => {
  const records = [
    ...monthly("ethanol", 1e6, "gal", 1, 6),
    ...monthly("electricity", 805300, "kWh", 1, 6),
  ];
  const result = review(records, { period: periodOf("ethanol-corn", records) });
  assert.equal(row(result, "volume").value, null);
  assert.equal(row(result, "volume").fullYear.months, 6);
  near(row(result, "volume").fullYear.value, (6e6 / 181) * 365, "full year");
  near(row(result, "kwh").value, 0.01, "kwh");
});

test("gas follows the heating value basis of the factor in the form", () => {
  const records = [
    ...monthly("ethanol", 1e6, "gal"),
    ...monthly("natural_gas", 20000, "MMBtu (HHV)"),
  ];
  const lhv = row(review(records), "ng");
  const hhv = row(review(records, { form: { gasBasis: "HHV", gasfactor: 60 } }), "ng");
  near(hhv.value, (20000 * 1055.05585262) / (1e6 * MJ), "HHV");
  near(lhv.value, (hhv.value * 983) / 1089, "LHV");
  assert.match(hhv.unit, /HHV/);
  assert.match(lhv.unit, /LHV/);
});

test("a yearly total beside its monthly bills counts once", () => {
  const made = monthly("ethanol", 1e6, "gal");
  const total = record("electricity", 12e5, "kWh", year.start, year.end);
  const full = review([...made, ...monthly("electricity", 1e5, "kWh"), total]);
  assert.deepEqual([...full.leftOut.keys()], [total.id]);
  near(row(full, "kwh").value, 0.1 / MJ, "monthly bills");
  // Two bills say less than the total, so the total stays.
  const few = monthly("electricity", 1e5, "kWh", 1, 2);
  const part = review([...made, ...few, total]);
  assert.deepEqual(
    [...part.leftOut.keys()],
    few.map(({ id }) => id),
  );
  near(row(part, "kwh").value, 0.1 / MJ, "yearly total");
});

test("ethanol bought by the gallon gives no weight", () => {
  const records = [
    ...monthly("fuel", 1e6, "gal"),
    ...monthly("feedstock", 17e5, "gal"),
    ...monthly("feedstock_distance", 100, "mi"),
  ];
  const result = review(records, { pathwayId: "saf-atj" });
  assert.equal(row(result, "upMass0"), undefined);
  assert.equal(result.unused.length, 1);
  near(row(result, "upKm0").value, 160.9344, "km");
});

test("the period is at most a year", () => {
  const two = [
    record("ethanol", 1, "gal", "2024-01-01", "2024-12-31"),
    record("ethanol", 1, "gal", "2025-01-01", "2025-12-31"),
  ];
  assert.deepEqual(periodOf("ethanol-corn", two), year);
  assert.equal(periodProblem(year), null);
  assert.match(periodProblem({ start: "2024-01-01", end: "2025-12-31" }), /one year/);
  assert.match(periodProblem({ start: "", end: "2025-12-31" }), /both dates/);
});

test("what bills cannot show is listed as still needed", () => {
  const needed = stillNeeded("ethanol-corn", { upstream: 25 }, { volume: 1, ng: 0, kwh: 0.01 });
  assert.deepEqual(needed, [
    "Feedstock transport distance",
    "Feedstock mass moved",
    "Transport emission factor",
    "Grid emission intensity",
  ]);
  assert.ok(needsHeatingValue("wood-pellets"));
  assert.ok(stillNeeded("wood-pellets", {}, {}).includes("Fuel lower heating value"));
  assert.ok(checklistOf("rng-landfill").every(({ key }) => key !== "feedstock_distance"));
});
