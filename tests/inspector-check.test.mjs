import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import {
  checkFile,
  checkInput,
  findingFingerprint,
  lcfsCiLimit,
  periodMonths,
  summarize,
} from "../src/features/inspector/check.ts";
import { explainFinding, formatMonths, parseNumber } from "../src/features/inspector/format.ts";
import { aiLimit, usableReadings } from "../src/features/inspector/readings.ts";
import { checklistFor, convert } from "../src/features/inspector/checklist.ts";
import { fileInputSchema, documentType } from "../src/features/inspector/contracts.ts";
import { blankInputs, inputsFromCalculation } from "../src/features/inspector/from-calculation.ts";

const checklist = checklistFor({ pathwayId: "ethanol-corn", program: "lcfs" });
const item = (key) => checklist.find((entry) => entry.key === key);
const year = { start: "2025-01-01", end: "2025-12-31" };
const lastDay = (month) => new Date(Date.UTC(2025, month, 0)).toISOString().slice(0, 10);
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
  origin: "manual",
  ...extra,
});
const monthly = (key, amount, unit, skip = []) =>
  Array.from({ length: 12 }, (_, index) => index + 1)
    .filter((month) => !skip.includes(month))
    .map((month) =>
      record(key, amount, unit, `2025-${String(month).padStart(2, "0")}-01`, lastDay(month)),
    );
const power = (reported, ciShare = null) => ({
  key: "electricity",
  reported,
  unit: "kWh",
  ciShare,
});

test("twelve matching bills resolve an input", () => {
  const check = checkInput(
    item("electricity"),
    power(1200),
    monthly("electricity", 100, "kWh"),
    year,
  );
  assert.equal(check.status, "matches");
  assert.equal(check.gapPct, 0);
  assert.equal(check.resolved, true);
  assert.equal(check.ciEffect, null);
});

test("a missing month is named even when the total is far off", () => {
  const records = monthly("electricity", 100, "kWh", [9]);
  const check = checkInput(item("electricity"), power(1200, 4), records, year);
  assert.equal(check.status, "months_missing");
  assert.deepEqual(
    check.months.filter((month) => !month.covered).map((month) => month.month),
    ["2025-09"],
  );
  assert.ok(Math.abs(check.gapPct + 8.3333) < 0.001);
  assert.ok(Math.abs(check.ciEffect + 0.33333) < 0.001);
});

test("a repeated bill is a duplicate, and equal amounts in different months are not", () => {
  const records = monthly("electricity", 100, "kWh");
  const copy = { ...records[2], id: "copy", documentId: "other", amount: 0.1, unit: "MWh" };
  const check = checkInput(item("electricity"), power(1200), [...records, copy], year);
  assert.equal(check.status, "duplicate");
  assert.deepEqual(check.duplicateIds, ["copy"]);
  assert.equal(Object.keys(check.duplicateOf).length, 1);
  assert.notEqual(check.duplicateOf.copy, "copy");
});

test("two meters billed for the same month both count", () => {
  const records = [...monthly("electricity", 60, "kWh"), ...monthly("electricity", 40, "kWh")];
  assert.equal(checkInput(item("electricity"), power(1200), records, year).status, "matches");
});

test("figures read by AI count at once", () => {
  const ai = monthly("electricity", 100, "kWh").map((r) => ({ ...r, origin: "ai" }));
  const check = checkInput(item("electricity"), power(1200), ai, year);
  assert.equal(check.status, "matches");
  assert.equal(check.evidence, 1200);
});

test("a figure whose unit cannot be converted is never dropped silently", () => {
  const wrong = record("electricity", 5, "gal", "2025-01-01", "2025-01-31");
  const alone = checkInput(item("electricity"), power(1200), [wrong], year);
  assert.equal(alone.status, "wrong_unit");
  const records = [...monthly("electricity", 100, "kWh"), wrong];
  const partly = checkInput(item("electricity"), power(1200), records, year);
  assert.equal(partly.evidence, 1200);
  assert.equal(partly.status, "wrong_unit");
});

test("missing months in a row are named as a range", () => {
  const records = monthly("electricity", 100, "kWh", [1, 2, 3, 4, 9]);
  const check = checkInput(item("electricity"), power(1200), records, year);
  assert.match(
    explainFinding({ ...check, issues: ["months_missing"] }),
    /covers Jan 2025 to Apr 2025, Sept? 2025\.$/,
  );
});

test("a bill that crosses the period counts only its days inside", () => {
  const records = Array.from({ length: 13 }, (_, i) =>
    record(
      "electricity",
      310,
      "kWh",
      new Date(Date.UTC(2024, 11 + i, 16)).toISOString().slice(0, 10),
      new Date(Date.UTC(2025, i, 15)).toISOString().slice(0, 10),
    ),
  );
  const check = checkInput(item("electricity"), power(null), records, year);
  assert.equal(check.status, "matches");
  assert.deepEqual(check.proratedIds, [records[0].id, records[12].id]);
  assert.equal(check.counted[records[0].id], 150);
  assert.equal(check.counted[records[12].id], 160);
  assert.match(explainFinding(check), /2 bills cross the edge/);
});

test("records outside the period, and long ones across its edge, are held back", () => {
  const records = [
    ...monthly("electricity", 100, "kWh"),
    record("electricity", 100, "kWh", "2026-01-01", "2026-01-31"),
    record("electricity", 100, "kWh", "2025-10-01", "2026-03-31"),
  ];
  const check = checkInput(item("electricity"), power(1200), records, year);
  assert.equal(check.status, "outside_period");
  assert.equal(check.outsideIds.length, 2);
  assert.equal(check.evidence, 1200);
});

test("an annual total beside monthly bills is not counted silently", () => {
  const annual = record("ethanol", 1200, "gal", year.start, year.end);
  const records = [...monthly("ethanol", 100, "gal"), annual];
  const gallons = { key: "ethanol", reported: null, unit: "gal", ciShare: null };
  const check = checkInput(item("ethanol"), gallons, records, year);
  assert.equal(check.status, "overlap");
  assert.deepEqual(check.overlapIds, [annual.id]);
  assert.equal(check.resolved, false);
});

test("a month with an extra digit is flagged, a slow month is not", () => {
  const records = monthly("electricity", 100, "kWh");
  records[1] = { ...records[1], amount: 60 };
  assert.equal(checkInput(item("electricity"), power(null), records, year).status, "matches");
  records[4] = { ...records[4], amount: 1000 };
  const check = checkInput(item("electricity"), power(null), records, year);
  assert.equal(check.status, "unusual");
  assert.deepEqual(
    check.months.filter((month) => month.unusual).map((month) => month.month),
    ["2025-05"],
  );
});

test("a credit lowers the total without counting as coverage or a repeat", () => {
  const credit = record("electricity", -120, "kWh", "2025-01-01", "2025-06-30");
  const all = [...monthly("electricity", 100, "kWh"), credit];
  const check = checkInput(item("electricity"), power(1080), all, year);
  assert.equal(check.status, "matches");
  assert.equal(check.evidence, 1080);
  const missing = [...monthly("electricity", 100, "kWh", [3]), credit];
  assert.equal(
    checkInput(item("electricity"), power(null), missing, year).status,
    "months_missing",
  );
  assert.deepEqual(["(1,200)", "−5", "-5", ""].map(parseNumber), [-1200, -5, -5, null]);
});

test("distances are weighted by what was hauled", () => {
  const input = { key: "corn_distance", reported: null, unit: "mi", ciShare: null };
  const whole = (miles, extra) => record("corn_distance", miles, "mi", year.start, year.end, extra);
  const near = whole(20, { documentId: "a", hauled: 999_000 });
  const far = whole(200, { documentId: "b" });
  const vague = checkInput(item("corn_distance"), input, [near, far], year);
  assert.equal(vague.status, "unweighted");
  // The same document's corn receipts supply the missing quantity.
  const corn = record("corn", 1000 * 56, "lb", year.start, year.end, { documentId: "b" });
  const check = checkInput(item("corn_distance"), input, [near, far, corn], year);
  assert.equal(check.status, "matches");
  assert.ok(Math.abs(check.evidence - 20.18) < 1e-9);
});

test("an explanation covers every issue shown and never unread or blank ones", () => {
  const records = monthly("electricity", 100, "kWh", [9]);
  const found = checkInput(item("electricity"), power(2000), records, year);
  assert.deepEqual(found.issues, ["months_missing", "mismatch"]);
  assert.match(explainFinding(found), /Sept? 2025.*lower than the reported value/);
  const explain = (text) => ({ text, at: "", fingerprint: findingFingerprint(found) });
  const run = (list, text) =>
    checkInput(item("electricity"), power(2000), list, year, explain(text)).resolved;
  assert.equal(run(records, "Shutdown"), true);
  assert.equal(run(records, "   "), false);
  const wrong = record("electricity", 5000, "gal", "2025-09-01", "2025-09-30");
  assert.equal(run([...records, wrong], "Shutdown"), false);
});

test("mid-month billing cycles still cover every month", () => {
  const records = [
    record("electricity", 100, "kWh", "2025-01-01", "2025-01-14"),
    ...Array.from({ length: 11 }, (_, i) =>
      record(
        "electricity",
        100,
        "kWh",
        `2025-${String(i + 1).padStart(2, "0")}-15`,
        `2025-${String(i + 2).padStart(2, "0")}-14`,
      ),
    ),
    record("electricity", 100, "kWh", "2025-12-15", "2025-12-31"),
  ];
  assert.equal(checkInput(item("electricity"), power(1300), records, year).status, "matches");
});

test("gas heating values are converted before comparing", () => {
  const gas = { key: "natural_gas", reported: 12_000, unit: "MMBtu (HHV)", ciShare: null };
  const therms = monthly("natural_gas", 10_000, "therm");
  assert.equal(checkInput(item("natural_gas"), gas, therms, year).status, "matches");
  const lower = checkInput(item("natural_gas"), { ...gas, unit: "MMBtu (LHV)" }, therms, year);
  assert.equal(lower.status, "mismatch");
  assert.ok(Math.abs(lower.gapPct + 9.73) < 0.01);
  assert.equal(convert(1, "kWh", "MMBtu (HHV)", "gas"), null);
});

test("distances are averaged, not added", () => {
  const input = { key: "corn_distance", reported: 50, unit: "mi", ciShare: null };
  const check = checkInput(item("corn_distance"), input, monthly("corn_distance", 49, "mi"), year);
  assert.equal(check.evidence, 49);
  assert.equal(check.status, "matches");
});

test("a reported zero with real evidence is a mismatch", () => {
  const check = checkInput(item("electricity"), power(0), monthly("electricity", 1, "kWh"), year);
  assert.equal(check.status, "mismatch");
  assert.equal(check.gapPct, null);
});

test("an explanation lapses when the evidence changes", () => {
  const records = monthly("electricity", 100, "kWh", [9]);
  const found = checkInput(item("electricity"), power(1200), records, year);
  const explanation = { text: "Shutdown", at: "", fingerprint: findingFingerprint(found) };
  const explained = checkInput(item("electricity"), power(1200), records, year, explanation);
  assert.equal(explained.resolved, true);
  const changed = checkInput(item("electricity"), power(1200), records.slice(1), year, explanation);
  assert.equal(changed.resolved, false);
  assert.equal(changed.explanation, null);
});

test("a new file lists every input as open", () => {
  const checks = checkFile(
    checklist,
    { inputs: [power(5)], explanations: {}, periodStart: year.start, periodEnd: year.end },
    [],
  );
  const { total, withEvidence, open } = summarize(checks);
  assert.deepEqual([total, withEvidence, open.length], [8, 0, 8]);
  assert.equal(checks.find((check) => check.key === "electricity").status, "no_evidence");
  assert.equal(checks.find((check) => check.key === "corn").status, "no_evidence");
});

test("the LCFS limit is the greater of 5% and 2 g", () => {
  assert.ok(Math.abs(lcfsCiLimit(68.4) - 3.42) < 1e-9);
  assert.equal(lcfsCiLimit(20), 2);
  assert.equal(lcfsCiLimit(-300), 15);
});

test("CIVanta per-MJ inputs become period totals", () => {
  const inputs = inputsFromCalculation(
    {
      id: "x",
      plant_name: "Prairie Ethanol",
      pathway_id: "ethanol-corn",
      ci: 60,
      parts: { "Process heat": 23.5, Electricity: 3.5 },
      inputs: { generic: { volume: 62e6, ng: 0.34, kwh: 0.00869, kg: 0.109, km: 80.4672 } },
    },
    "lcfs",
  );
  const get = (key) => inputs.find((input) => input.key === key);
  assert.equal(get("ethanol").reported, 62e6);
  assert.ok(Math.abs(get("natural_gas").reported - 1_609_000) < 1000);
  assert.equal(get("natural_gas").ciShare, 23.5);
  assert.ok(Math.abs(get("electricity").reported - 43_388_000) < 5000);
  assert.equal(get("corn_distance").reported, 50);
  assert.equal(get("distillers_grains").reported, null);
});

test("file setup rejects impossible periods and unreadable documents", () => {
  const file = {
    plantName: "Prairie",
    program: "lcfs",
    pathwayId: "ethanol-corn",
    periodStart: "2025-01-01",
    periodEnd: "2025-12-31",
    reportedCi: 68.4,
    ciSource: "program",
    inputs: [],
  };
  assert.equal(fileInputSchema.safeParse(file).success, true);
  assert.equal(fileInputSchema.safeParse({ ...file, periodEnd: "2024-12-31" }).success, false);
  assert.equal(fileInputSchema.safeParse({ ...file, periodEnd: "2025-02-30" }).success, false);
  assert.equal(documentType("Bill.JPEG"), "jpg");
  assert.equal(documentType("IMG_1.HEIF"), "heic");
  assert.equal(documentType("bill.exe"), null);
  assert.deepEqual(periodMonths("2025-11-15", "2026-02-01"), [
    "2025-11",
    "2025-12",
    "2026-01",
    "2026-02",
  ]);
});

test("without a reported value, complete evidence is enough", () => {
  const examples = JSON.parse(
    readFileSync(new URL("./fixtures/inspector-examples.json", import.meta.url), "utf8"),
  );
  const records = examples.documents.flatMap(({ name, figures }) =>
    figures.map((figure, index) => ({
      ...figure,
      id: `${name}-${index}`,
      documentId: name,
      origin: "ai",
    })),
  );
  const file = { inputs: [], explanations: {}, periodStart: "2025-01-01", periodEnd: "2025-12-31" };
  const checks = checkFile(
    checklistFor({ pathwayId: "ethanol-corn", program: "lcfs" }),
    { ...file, inputs: blankInputs({ pathwayId: "ethanol-corn", program: "lcfs" }) },
    records,
  );
  assert.deepEqual(Object.fromEntries(checks.map((check) => [check.key, check.status])), {
    ethanol: "matches",
    corn: "matches",
    natural_gas: "months_missing",
    electricity: "duplicate",
    distillers_grains: "matches",
    denaturant: "matches",
    corn_distance: "matches",
    ethanol_distance: "matches",
  });
});

test("only usable AI readings are kept", () => {
  const good = {
    inputKey: "electricity",
    amount: 3_657_600,
    unit: "kWh",
    periodStart: "2025-06-01",
    periodEnd: "2025-06-30",
    location: "Page 1",
    sourceText: "Total energy used 3,657,600 kWh",
  };
  const bad = [
    { ...good, unit: "MMBtu (HHV)" },
    { ...good, inputKey: "diesel" },
    { ...good, amount: "3657600" },
    { ...good, periodEnd: "2025-06-31" },
    { ...good, inputKey: "corn_distance", unit: "mi", amount: 0 },
    null,
  ];
  assert.deepEqual(usableReadings({ readings: [good, ...bad] }, checklist), [good]);
  assert.deepEqual(usableReadings({ error: "x" }, checklist), []);
  assert.equal(aiLimit({ type: "pdf", size: 1000 }), null);
  assert.match(aiLimit({ type: "pdf", size: 5_000_000 }), /4 MB/);
  assert.match(aiLimit({ type: "xls", size: 10 }), /xlsx/);
});

test("a whole month is named, and any other period keeps both dates", () => {
  assert.equal(formatMonths("2024-02-01", "2024-02-29"), "Feb 2024");
  assert.equal(formatMonths("2025-02-01", "2025-02-27"), "1 Feb 2025 to 27 Feb 2025");
  assert.equal(formatMonths("2024-12-18", "2025-01-17"), "18 Dec 2024 to 17 Jan 2025");
  assert.equal(formatMonths("2025-01-01", "2025-03-31"), "1 Jan 2025 to 31 Mar 2025");
});
