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
    read("allocation.js"),
    calculator.split("\n")[0],
    "let sel={id:''},generic={},allocation=newAllocation();",
    extract("const standardFuelSource", "function usesMeasuredLhv"),
    extract("function validate(obj,fields)", "function computeDairy()"),
    extract("function inputError", "const CIVANTA_ENGINE_VERSION"),
    extract("function scenarioFor", "const OPT_LABELS"),
    extract("const exampleEconomics", "function emptyEconomics"),
    extract("const hasScreeningLcfs", "function econAnnualMj"),
    extract("function economicScenarioFor", "function loadEconUI"),
    `function economics(id, form, levers, costs = {}) {
      sel = {id};
      generic = {_mode: 'detailed', ...form};
      const run = computeGeneric();
      return {run, result: economicScenarioFor(run, {power: 0, rail: 0, heat: 0, tuning: 0, ...levers}, {...exampleEconomics, share: 100, ...costs})};
    }`,
  ].join("\n"),
  context,
);
const economics = vm.runInContext("economics", context);
const near = (actual, expected) =>
  assert.ok(
    Math.abs(actual - expected) <= 1e-9 * Math.max(1, Math.abs(expected)),
    `${actual} is not ${expected}`,
  );
const plant = { volume: 1e6, ng: 0.3, kwh: 0.02, grid: 400, gasfactor: 63, upstream: 25 };
const leg = (index, km, mass) => ({
  [`upMode${index}`]: 1,
  [`upKm${index}`]: km,
  [`upMass${index}`]: mass,
  [`upEf${index}`]: 100,
});

test("a haul typed as a transport leg gives a net benefit", () => {
  const { result } = economics("ethanol-corn", { ...plant, ...leg(0, 80, 0.044) }, { power: 50 });
  for (const key of ["opex", "net", "mac"]) assert.ok(Number.isFinite(result[key]), key);
  near(result.net, result.credit - result.annualCapex - result.opex);
});

test("rail cost covers every leg, and not an older distance kept with the plant", () => {
  const legs = { ...leg(0, 80, 0.044), ...leg(1, 300, 0.05) };
  const change = (form) => {
    const at = (railCost) =>
      economics("ethanol-corn", { ...plant, ...form }, { rail: 50 }, { railCost }).result.opex;
    return at(0.02) - at(0);
  };
  const expected = ((80 * 0.044 + 300 * 0.05) / 1000) * 1e6 * 80.53 * 0.5 * 0.02;
  near(change(legs), expected);
  near(change({ ...legs, km: 999, kg: 9 }), expected);
});

test("a plant saved with one distance and mass keeps its economics", () => {
  const old = economics(
    "ethanol-corn",
    { ...plant, km: 80, kg: 0.044, truckfactor: 100 },
    { rail: 50 },
    { railCost: 0.02 },
  );
  const legs = economics(
    "ethanol-corn",
    { ...plant, ...leg(0, 80, 0.044) },
    { rail: 50 },
    { railCost: 0.02 },
  );
  near(legs.run.ci, old.run.ci);
  near(legs.result.net, old.result.net);
});
