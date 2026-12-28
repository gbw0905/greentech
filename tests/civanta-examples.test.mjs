import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const read = (name) =>
  readFileSync(new URL(`../public/civanta-workspace/${name}`, import.meta.url), "utf8");
const calculator = read("calculator.js");
const extract = (start, end) =>
  calculator.slice(calculator.indexOf(start), calculator.indexOf(end, calculator.indexOf(start)));
const context = vm.createContext({});
vm.runInContext(
  [
    ...["global-electricity-data", "energy-factors", "pathway-inventory", "allocation"].map(
      (name) => read(`${name}.js`),
    ),
    read("example-inputs.js"),
    calculator.split("\n")[0],
    "let sel={id:''},generic={},dairy={},allocation=newAllocation();",
    extract("const standardFuelSource", "function syncInventoryRequired"),
    extract("function validateRouteInventory", "const DSEC="),
    "const dairyNumericFields=Object.keys(dairyExample).filter(key=>key!=='digester');",
    extract("function validate(obj,fields)", "const CIVANTA_ENGINE_VERSION"),
    `function example(id, form = {}) {
      sel = {id};
      const path = CATALOG.find(item => item.id === id);
      if (id === 'rng-dairy') { dairy = fillDairyWithExample(form); return {form: dairy, run: computeDairy()}; }
      generic = fillWithExample(path, form);
      validateRouteInventory();
      return {form: generic, run: computeGeneric()};
    }`,
  ].join("\n"),
  context,
);
const evaluate = (code) => vm.runInContext(code, context);
const example = (id, form) => {
  const { form: values, run } = evaluate("example")(id, form);
  return { form: JSON.parse(JSON.stringify(values)), ci: run.ci, parts: run.parts, run };
};
const catalog = JSON.parse(evaluate("JSON.stringify(CATALOG)"));
const inventory = JSON.parse(evaluate("JSON.stringify(pathwayInventory)"));
const near = (actual, expected, message, tolerance = 1e-4) =>
  assert.ok(
    Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)),
    `${message}: ${actual} is not ${expected}`,
  );

test("every pathway has a complete example that runs, and no two are the same", () => {
  const seen = new Map();
  for (const { id } of catalog) {
    const { form, ci } = example(id);
    assert.ok(Number.isFinite(ci), id);
    // Only biogas examples hold an avoided-methane credit.
    if (!id.startsWith("rng-")) assert.ok(form.upstream >= 0, id);
    const { _filled, ...values } = form;
    const key = JSON.stringify(values);
    assert.equal(seen.get(key), undefined, `${id} repeats ${seen.get(key)}`);
    seen.set(key, id);
  }
  assert.equal(seen.size, 84);
});

test("examples stay close to the pathway's catalog or published CI", () => {
  for (const { id, ci } of catalog) {
    if (id === "rng-dairy") continue;
    const published = inventory[id]?.find(({ result }) => result?.unit === "g CO₂e/MJ")?.result
      .value;
    const run = example(id).ci;
    // Nearer hauls and cleaner grids than the catalog's 500 km and 400 g/kWh lower it a little.
    if (ci !== null) assert.ok(run <= ci + 9 && run >= ci - 16, `${id}: ${run} against ${ci}`);
    else if (published) near(run, published, id, 0.001);
  }
});

test("what the member entered is never changed", () => {
  const entries = { ng: 0.41, upKm0: 212, grid: 95, volume: 7_000_000, chemical1Kg: 0.004 };
  for (const { id } of catalog) {
    if (id === "rng-dairy") continue;
    const { form } = example(id, { ...entries });
    for (const [key, value] of Object.entries(entries))
      assert.equal(form[key], value, `${id} ${key}`);
    for (const key of Object.keys(entries)) assert.ok(!(key in form._filled), `${id} ${key}`);
  }
});

test("a second example keeps the entries and replaces only what the first one filled", () => {
  const first = example("ethanol-corn", { ng: 0.3 }).form;
  const second = example("ethanol-corn", { ...first, volume: 200_000_000 }).form;
  assert.equal(second.ng, 0.3);
  assert.equal(second.volume, 200_000_000);
  assert.ok(second.upKm0 > first.upKm0, "a bigger plant hauls its corn further");
  assert.deepEqual(example("ethanol-corn", structuredClone(first)).form, first);
});

test("the electricity factor follows the region or source that was entered", () => {
  const value = (region) => evaluate(`examplePower(${JSON.stringify(region)}).value`);
  const brazil = example("ethanol-corn", { powerRegion: "brazil" }).form;
  assert.equal(brazil.grid, value("Brazil"));
  assert.match(brazil.powerReference, /Ember/);
  assert.equal(example("ethanol-corn", { powerSource: 4 }).form.grid, 12);
  const egrid = example("ethanol-corn", { powerRegion: "United States / CAMX" }).form;
  near(egrid.grid, value("United States / CAMX"), "eGRID");
  assert.match(egrid.powerReference, /eGRID/);
  // A typed factor has no known source, so none is claimed for it.
  const typed = example("ethanol-corn", { grid: 123 }).form;
  for (const key of ["powerRegion", "powerSource", "powerReference"])
    assert.equal(typed[key], undefined);
  assert.equal(example("ethanol-corn", { powerRegion: "Atlantis" }).form.powerReference, undefined);
});

test("hauls match the mode, distance or factor that was entered", () => {
  const marine = example("biodiesel-soy", { upMode0: 3 }).form;
  assert.deepEqual([marine.upKm0, marine.upEf0], [6000, 8]);
  assert.equal(example("ethanol-corn", { upKm0: 1800 }).form.upMode0, 2);
  assert.equal(example("biodiesel-soy", { upEf0: 95 }).form.upMode0, 1);
  const second = example("ethanol-corn", {
    upMode0: 1,
    upKm0: 40,
    upMass0: 0.1,
    upEf0: 90,
    upMode1: 2,
  }).form;
  assert.equal(second.upMass1, 0.1);
  assert.equal(second.upMode2, undefined);
});

test("starting an optional stage completes it without counting it twice", () => {
  const plain = example("ethanol-corn");
  const started = example("ethanol-corn", { chemical1Kg: 0.001, truckKm: 130, exhaustVehicle: 1 });
  for (const stage of ["Chemicals and fugitives", "Fuel distribution", "End use"])
    assert.ok(Number.isFinite(started.parts[stage]), stage);
  near(started.ci, plain.ci, "total");
  assert.equal(started.form.railKm, undefined);
  assert.equal(plain.form.chemical1Kg, undefined);
});

test("cultivation and collection are filled when chosen, and never invented for a residue", () => {
  const corn = example("ethanol-corn", { upMethod: 2, nitrogen: 200 }).form;
  near(corn.soilN2o, 200 * 0.0208 + 0.5, "soil N₂O follows the nitrogen entered");
  assert.equal(corn.upstream, undefined);
  assert.equal(corn.upMass0, corn.feedRate);
  assert.equal(example("ethanol-corn", { upMethod: 2, upMass0: 0.12 }).form.feedRate, 0.12);
  assert.ok(example("biodiesel-uco", { upMethod: 3 }).parts.Upstream > 0);
  assert.throws(() => example("biodiesel-uco", { upMethod: 2 }), /feedstock consumption/);
});

test("e-SAF examples keep the carbon balance around the values entered", () => {
  near(example("saf-ptl").ci, 15.8, "the example's own CI");
  for (const entries of [
    { esafCo2Kg: 0.09 },
    { esafProcessCo2: 4 },
    { esafCoproductCo2: 3 },
    { esafCo2Kg: 0.085, esafProcessCo2: 10 },
    { esafCarbonSource: 2 },
    { esafCarbonSource: 3 },
    { esafCarbonSource: 4 },
    { esafCarbonMode: 3 },
    { esafCarbonMode: 1 },
  ])
    assert.ok(Number.isFinite(example("saf-ptl", { ...entries }).ci), JSON.stringify(entries));
});

test("dairy gas and energy follow the herd, the months and each other", () => {
  const usual = JSON.parse(evaluate("JSON.stringify(dairyExample)"));
  const plain = example("rng-dairy");
  const { _filled, _example, ...values } = plain.form;
  assert.deepEqual(values, usual);
  const half = example("rng-dairy", { cows: usual.cows / 2, months: 10 });
  near(half.form.raw, usual.raw, "half the herd for twice the months", 0.01);
  near(half.ci, plain.ci, "CI", 0.02);
  const sold = example("rng-dairy", { injected: usual.injected * 2 });
  near(sold.form.cows, usual.cows * 2, "herd", 0.01);
  near(sold.ci, plain.ci, "CI", 0.02);
  assert.ok(example("rng-dairy", { raw: 1_000_000 }).form.biogasToUpgrading < 1_000_000);
});
