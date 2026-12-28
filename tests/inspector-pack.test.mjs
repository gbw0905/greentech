import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ExcelJS from "exceljs";
import { checkFile } from "../src/features/inspector/check.ts";
import { checklistFor } from "../src/features/inspector/checklist.ts";
import { buildPack, sha256 } from "../src/features/inspector/pack.ts";
import { __modules, DAIRY } from "../public/tools/workspace-engine.mjs";

const reference = {
  factors: __modules["gbw-workspace/engine/source/ci-model.mjs"].backgroundFactors(),
  grids: DAIRY.LCFS_EF.grid,
  logo: new Uint8Array(
    readFileSync(
      new URL("../public/civanta-workspace/assets/client-workbook-logo.png", import.meta.url),
    ),
  ),
};

const original = new TextEncoder().encode("SAMPLE bill");

async function sample() {
  const file = {
    id: "file",
    plantName: "Płock Żółć 工厂",
    program: "lcfs",
    pathwayId: "ethanol-corn",
    periodStart: "2025-01-01",
    periodEnd: "2025-12-31",
    reportedCi: 68.4,
    ciSource: "program",
    inputs: [{ key: "electricity", reported: 1000, unit: "kWh", ciShare: 3.5 }],
    explanations: {},
  };
  const documents = ["../../bill.pdf", "../../bill.pdf"].map((name, index) => ({
    id: `document-${index}`,
    name,
    type: "pdf",
    size: original.length,
    sha256: "",
    uploadedAt: "2026-01-05T00:00:00Z",
  }));
  for (const document of documents) document.sha256 = await sha256(original);
  const records = [
    {
      id: "record",
      documentId: "document-1",
      inputKey: "electricity",
      amount: 1000,
      unit: "kWh",
      periodStart: "2025-01-01",
      periodEnd: "2025-12-31",
      location: "Page 1",
      sourceText: "",
      origin: "ai",
    },
  ];
  const detail = { file, documents, records };
  return { detail, checks: checkFile(checklistFor(file), file, records) };
}

const events = [
  {
    at: "2026-01-05T00:00:00Z",
    action: "document_added",
    detail: '{"id":"gone","name":"old.pdf"}',
  },
  {
    at: "2026-01-06T00:00:00Z",
    action: "figure_confirmed",
    detail: JSON.stringify({
      before: {
        inputKey: "electricity",
        amount: 900,
        unit: "kWh",
        periodStart: "2025-01-01",
        periodEnd: "2025-01-31",
        documentId: "gone",
      },
      after: {
        inputKey: "electricity",
        amount: 1000,
        unit: "kWh",
        periodStart: "2025-01-01",
        periodEnd: "2025-01-31",
        documentId: "gone",
      },
    }),
  },
  { at: "2026-01-07T00:00:00Z", action: "something_new", detail: "not json" },
];

async function open(pack) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(pack.bytes);
  return workbook;
}
const column = (sheet, number) => sheet.getColumn(number).values.filter((value) => value != null);

test("the workbook holds the results, figures, documents and readable history", async () => {
  const { detail, checks } = await sample();
  const pack = await buildPack(detail, checks, events, reference);
  assert.match(pack.name, /2025-01-01-to-2025-12-31-DRAFT\.xlsx$/);
  assert.doesNotMatch(pack.name, /[/\\]/);

  const workbook = await open(pack);
  assert.deepEqual(
    workbook.worksheets.map((sheet) => sheet.name),
    [
      "Summary",
      "Figures",
      "Documents",
      "Change history",
      "Emission factors",
      "Global factor library",
      "Keys",
      "Sources & methods",
      "Copyright & Data Protection",
    ],
  );
  const summary = workbook.getWorksheet("Summary");
  assert.equal(summary.getCell("A2").value, detail.file.plantName);
  assert.match(summary.getCell("A8").value, /^DRAFT\. 7 issues are still open/);
  for (const check of checks) assert.ok(column(summary, 1).includes(check.label));
  const row = summary.getRow(summary.getColumn(1).values.indexOf("Electricity"));
  assert.deepEqual([row.getCell(3).value, row.getCell(4).value], [1000, 1000]);
  assert.equal(row.getCell(5).value, 0);

  const figures = workbook.getWorksheet("Figures");
  assert.equal(figures.getCell("A9").value, "Input");
  assert.equal(figures.getCell("B10").value.toISOString().slice(0, 10), "2025-01-01");
  assert.deepEqual(
    ["D10", "F10", "I10", "J10", "K10", "L10"].map((cell) => figures.getCell(cell).value),
    [1000, 1000, "Counted", 2, "../../bill.pdf", "Page 1"],
  );
  assert.equal(workbook.getWorksheet("Documents").getCell("F11").value, await sha256(original));

  const history = workbook.getWorksheet("Change history");
  assert.equal(history.getCell("C10").value, "old.pdf");
  assert.equal(history.getCell("B11").value, "Figure changed");
  assert.match(
    history.getCell("C11").value,
    /Before: Electricity: 900 kWh.*\nAfter: .*1,000 kWh.*old\.pdf/,
  );
  assert.equal(history.getCell("C12").value, "not json");

  // Every factor names its source, and only this file's inputs are listed.
  const factors = workbook.getWorksheet("Emission factors");
  const rows = [];
  factors.eachRow((row, number) => {
    if (number > 9 && row.getCell(3).value !== null && row.getCell(2).value) rows.push(row);
  });
  assert.ok(rows.length > 20);
  assert.ok(rows.every((row) => row.getCell(5).value));
  const inputs = new Set(rows.map((row) => row.getCell(1).value));
  for (const name of ["Natural gas", "Electricity", "Denaturant", "Haul distances"])
    assert.ok(inputs.has(name), name);
  const corn = rows.find((row) => row.getCell(2).value === "Corn grain");
  assert.equal(corn.getCell(1).value, "Corn received");
  assert.ok(!inputs.has("Methanol used"));
  const library = column(workbook.getWorksheet("Global factor library"), 1);
  for (const { item } of reference.factors) assert.ok(library.includes(item), item);
  assert.equal(workbook.getWorksheet("Summary").getImages().length, 1);
});

test("nothing in the workbook marks the example documents", async () => {
  const { detail, checks } = await sample();
  const example = { ...detail, documents: detail.documents.map((d) => ({ ...d, example: true })) };
  const pack = await buildPack(example, checks, events, reference);
  assert.match(pack.name, /-DRAFT\.xlsx$/);
  const workbook = await open(pack);
  assert.match(workbook.getWorksheet("Summary").getCell("A8").value, /^DRAFT\./);
  for (const name of ["Summary", "Documents", "Keys"])
    workbook
      .getWorksheet(name)
      .eachRow((row) => assert.doesNotMatch(JSON.stringify(row.values), /example only|fictional/i));
});

test("a draft names its one open issue at the top", async () => {
  const { detail, checks } = await sample();
  const gap = checks.find((check) => !check.resolved);
  const rest = checks.filter((check) => check.resolved);
  const pack = await buildPack(detail, [gap, ...rest], events, reference);
  const note = (await open(pack)).getWorksheet("Summary").getCell("A8").value;
  assert.ok(note.startsWith(`DRAFT. 1 issue is still open: ${gap.label}. `), note);
});

test("a workbook without documents stays a draft even when everything is explained", async () => {
  const { detail } = await sample();
  const empty = { ...detail, documents: [], records: [] };
  const pack = await buildPack(empty, [], events, reference);
  assert.match(pack.name, /-DRAFT\.xlsx$/);
});
