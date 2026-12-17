import test from "node:test";
import assert from "node:assert/strict";
import { proposeInput } from "../public/civanta-workspace/pdf-input-units.mjs";

const field = { key: "kwh", unit: "kWh/MJ fuel" };
const bill = {
  value: "35",
  unit: "MWh",
  quote: "Grid power consumed: 35 MWh",
  issue: "",
  evidence: "matched",
};

test("bill totals require fuel output from the same period and facility", () => {
  for (const denominator of [undefined, 0, -10]) {
    assert.equal(proposeInput(field, bill, denominator).needsOutput, true);
  }
  assert.equal(proposeInput(field, bill, 100000).value, 0.35);
  assert.equal(
    proposeInput({ key: "electricity", unit: "kWh over reporting period" }, bill).value,
    35000,
  );
});

test("preserves a reported zero and rejects mismatched units or evidence", () => {
  const total = { key: "electricity", unit: "kWh" };
  assert.equal(proposeInput(total, { ...bill, value: "0", quote: "Power 0 MWh" }).value, 0);
  for (const sample of [
    { quote: "Power 135 MWh" },
    { quote: "Power 35 MWh/MJ" },
    { quote: "USD 35. Meter total 70 MWh" },
    { unit: "MMBtu HHV", quote: "Total 35 MMBtu HHV" },
    { evidence: "unmatched" },
    { issue: "Conflicting readings" },
  ])
    assert.equal(proposeInput(total, { ...bill, ...sample }).value, undefined);
});

test("rejects out-of-range percentages and supports an explicit supply choice", () => {
  assert.equal(
    proposeInput(
      { key: "capture", unit: "%" },
      { ...bill, value: "110", unit: "%", quote: "Capture 110%" },
    ).value,
    undefined,
  );
  assert.equal(
    proposeInput(
      { key: "powerSource", options: ["", "Solar", "Wind"] },
      { ...bill, value: "Wind", unit: "", quote: "Power source: Wind" },
    ).value,
    2,
  );
});
