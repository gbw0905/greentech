import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { checkFile } from "../src/features/inspector/check.ts";
import {
  checklistFor,
  convert,
  keepsMeaning,
  pathwayLabel,
  unitsFor,
} from "../src/features/inspector/checklist.ts";
import { fileInputSchema, MAX_DOCUMENT_BYTES } from "../src/features/inspector/contracts.ts";
import { blankInputs, inputsFromCalculation } from "../src/features/inspector/from-calculation.ts";
import { PATHWAYS } from "../src/features/inspector/pathways.ts";
import { PROGRAM_IDS } from "../src/features/inspector/programs.ts";

const calculator = readFileSync("public/civanta-workspace/calculator.js", "utf8");
const catalog = JSON.parse(calculator.slice(calculator.indexOf("["), calculator.indexOf("];") + 1));
const keys = (pathwayId, program = "lcfs") =>
  checklistFor({ pathwayId, program }).map((item) => item.key);
const calculation = (pathway_id, inputs, parts = {}) => ({
  id: "x",
  plant_name: "Plant",
  pathway_id,
  ci: 30,
  parts,
  inputs,
});
const near = (actual, expected) =>
  assert.ok(Math.abs(actual / expected - 1) < 1e-4, `${actual} is not ${expected}`);

test("Inspector lists the same pathways as the CIVanta calculator", () => {
  const facts = ({ id, group, feedstock, technology }) => [id, group, feedstock, technology];
  assert.deepEqual(PATHWAYS.map(facts), catalog.map(facts));
  assert.deepEqual(
    PATHWAYS.map(({ name }) => name),
    catalog.map(({ name }) => name.replaceAll(" — ", ", ")),
  );
  assert.deepEqual(
    PATHWAYS.map(({ usesGas }) => usesGas),
    catalog.map(({ gas }) => gas > 0),
  );
});

test("every pathway and program has a usable checklist", () => {
  const labels = PATHWAYS.map(({ id }) => pathwayLabel(id));
  assert.equal(new Set(labels).size, labels.length);
  for (const { id: pathwayId } of PATHWAYS)
    for (const program of PROGRAM_IDS) {
      const list = checklistFor({ pathwayId, program });
      const where = `${pathwayId} ${program}`;
      assert.equal(new Set(list.map((item) => item.key)).size, list.length, where);
      assert.equal(new Set(list.map((item) => item.label)).size, list.length, where);
      assert.ok(list.filter((item) => !item.optional).length >= 3, where);
      assert.equal(
        list.filter((item) => item.key === "fuel_sold").length,
        program === "45z" ? 1 : 0,
      );
      for (const { kind, weight } of list) {
        const [first] = unitsFor(kind);
        for (const unit of unitsFor(kind)) assert.ok(convert(1, unit, first, kind) > 0, where);
        assert.equal(convert(1, first, first, kind), 1, where);
        if (weight) {
          const load = list.find((item) => item.key === weight.key);
          assert.equal(load.kind, weight.kind, where);
          assert.equal(unitsFor(load.kind)[0], weight.unit, where);
        }
      }
      const file = {
        plantName: "Plant",
        program,
        pathwayId,
        periodStart: "2025-01-01",
        periodEnd: "2025-12-31",
        reportedCi: null,
        ciSource: "program",
        inputs: blankInputs({ pathwayId, program }),
      };
      assert.equal(fileInputSchema.safeParse(file).success, true, where);
    }
});

test("files saved for corn ethanol keep their inputs", () => {
  assert.deepEqual(keys("ethanol-corn").slice(0, 8), [
    "ethanol",
    "corn",
    "natural_gas",
    "electricity",
    "distillers_grains",
    "denaturant",
    "corn_distance",
    "ethanol_distance",
  ]);
});

test("checklists follow the process", () => {
  assert.ok(keys("biodiesel-soy").includes("methanol"));
  assert.ok(keys("rd-uco").includes("hydrogen"));
  assert.ok(keys("h2-smr-ccs").includes("stored_co2"));
  assert.ok(keys("rng-dairy").includes("cows"));
  assert.ok(!keys("h2-wind").includes("feedstock"));
  const units = (pathwayId, key) =>
    unitsFor(checklistFor({ pathwayId, program: "lcfs" }).find((item) => item.key === key).kind);
  assert.equal(units("ethanol-wheat", "feedstock")[0], "bu");
  assert.equal(units("h2-wind", "fuel")[0], "kg");
});

test("units convert to their known sizes", () => {
  near(convert(1, "tonne", "lb", "pounds"), 2204.62262);
  near(convert(1, "short ton", "tonne", "tonnes"), 0.90718474);
  near(convert(60, "lb", "bu", "wheat"), 1);
  near(convert(1, "MMscf", "kg", "hydrogen"), 2414);
  near(convert(1, "m³", "scf", "gas_volume"), 35.3147);
});

test("an optional input is checked only once something is known about it", () => {
  const file = {
    pathwayId: "rd-uco",
    program: "lcfs",
    periodStart: "2025-01-01",
    periodEnd: "2025-12-31",
    reportedCi: null,
    inputs: [],
    explanations: {},
  };
  const list = checklistFor(file);
  const shown = (inputs, records = []) =>
    checkFile(list, { ...file, inputs }, records).map((check) => check.key);
  assert.ok(!shown([]).includes("hydrogen"));
  assert.ok(shown([]).includes("natural_gas"));
  assert.ok(
    shown([{ key: "hydrogen", reported: 5, unit: "kg", ciShare: null }]).includes("hydrogen"),
  );
});

test("the average herd is weighted by time", () => {
  const cows = checklistFor({ pathwayId: "rng-dairy", program: "lcfs" });
  const record = (amount, periodStart, periodEnd) => ({
    id: periodStart,
    documentId: "d",
    inputKey: "cows",
    amount,
    unit: "head",
    periodStart,
    periodEnd,
    location: "",
    sourceText: "",
    origin: "manual",
  });
  const file = {
    periodStart: "2025-01-01",
    periodEnd: "2025-06-30",
    reportedCi: null,
    inputs: [],
    explanations: {},
  };
  const check = checkFile(cows, file, [
    record(3000, "2025-01-01", "2025-01-31"),
    record(3600, "2025-02-01", "2025-06-30"),
  ]).find((each) => each.key === "cows");
  near(check.evidence, (3000 * 31 + 3600 * 150) / 181);
});

test("figures keep their place only when the input still means the same", () => {
  const list = (pathwayId, program = "lcfs") => checklistFor({ pathwayId, program });
  const soy = list("biodiesel-soy");
  assert.equal(keepsMeaning("electricity", soy, list("rd-uco")), true);
  assert.equal(keepsMeaning("feedstock", soy, list("biodiesel-uco")), false);
  assert.equal(keepsMeaning("methanol", soy, list("rd-uco")), false);
  assert.equal(keepsMeaning("feedstock", soy, list("biodiesel-soy", "45z")), true);
});

test("a CIVanta calculation fills in amounts for each kind of fuel", () => {
  const get = (rows, key) => rows.find((row) => row.key === key);
  const generic = { volume: 1000, ng: 0.1, kwh: 0.01, upKm0: 160.9344, upMass0: 0.03 };
  const diesel = inputsFromCalculation(calculation("rd-soy", { generic }), "lcfs");
  near(get(diesel, "fuel").reported, 1000);
  near(get(diesel, "electricity").reported, 1000 * 131 * 0.01);
  near(get(diesel, "feedstock").reported, 1000 * 131 * 0.03 * 2.20462262);
  near(get(diesel, "feedstock_distance").reported, 100);

  const hydrogen = inputsFromCalculation(calculation("h2-biomass", { generic }), "lcfs");
  near(get(hydrogen, "fuel").reported, 1000);
  near(get(hydrogen, "electricity").reported, 1200);

  // The calculator counts pellets in kilograms and asks for their heating value.
  const pellets = inputsFromCalculation(
    calculation("wood-pellets", { generic: { ...generic, lhv: 17 } }),
    "lcfs",
  );
  near(get(pellets, "fuel").reported, 1);
  near(get(pellets, "electricity").reported, 170);

  const gas = inputsFromCalculation(calculation("rng-foodwaste", { generic }), "lcfs");
  near(get(gas, "fuel").reported, (1000 * 1089) / 983);

  const dairy = inputsFromCalculation(
    calculation("rng-dairy", {
      dairy: { injected: 90000, cows: 3000, electricity: 5e6, raw: 2e8 },
    }),
    "lcfs",
  );
  assert.equal(get(dairy, "fuel").reported, 90000);
  assert.equal(get(dairy, "cows").reported, 3000);
  assert.equal(get(dairy, "raw_biogas").reported, 2e8);
  assert.equal(get(dairy, "heifers").reported, null);
});

test("a CIVanta CI share is not carried into a program with its own method", () => {
  const source = calculation(
    "rd-soy",
    { generic: { volume: 1000, ng: 0.1, kwh: 0.01 } },
    { Electricity: 4 },
  );
  const share = (program) =>
    inputsFromCalculation(source, program).find((row) => row.key === "electricity").ciShare;
  assert.equal(share("lcfs"), 4);
  assert.equal(share("45z"), null);
});

test("the size limit is the one the screens state", () => {
  assert.equal(MAX_DOCUMENT_BYTES, 4 * 1024 * 1024);
});
