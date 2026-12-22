import assert from "node:assert/strict";
import test from "node:test";
import ExcelJS from "exceljs";
import { checkFile } from "../src/features/inspector/check.ts";
import { checklistFor } from "../src/features/inspector/checklist.ts";
import { buildPack, sha256 } from "../src/features/inspector/pack.ts";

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
  const pack = await buildPack(detail, checks, events);
  assert.match(pack.name, /2025-01-01-to-2025-12-31-DRAFT\.xlsx$/);
  assert.doesNotMatch(pack.name, /[/\\]/);

  const workbook = await open(pack);
  assert.deepEqual(
    workbook.worksheets.map((sheet) => sheet.name),
    ["Summary", "Figures", "Documents", "Change history"],
  );
  const summary = workbook.getWorksheet("Summary");
  assert.equal(summary.getCell("A2").value, detail.file.plantName);
  assert.match(summary.getCell("A3").value, /^DRAFT\. 7 issues are still open/);
  for (const check of checks) assert.ok(column(summary, 1).includes(check.label));
  const row = summary.getRow(summary.getColumn(1).values.indexOf("Electricity"));
  assert.deepEqual([row.getCell(3).value, row.getCell(4).value], [1000, 1000]);
  assert.equal(row.getCell(5).value, 0);

  const figures = workbook.getWorksheet("Figures");
  assert.equal(figures.rowCount, 2);
  assert.equal(figures.getCell("B2").value.toISOString().slice(0, 10), "2025-01-01");
  assert.deepEqual(
    ["D2", "F2", "I2", "J2", "K2", "L2"].map((cell) => figures.getCell(cell).value),
    [1000, 1000, "Counted", 2, "../../bill.pdf", "Page 1"],
  );
  assert.equal(workbook.getWorksheet("Documents").getCell("F3").value, await sha256(original));

  const history = workbook.getWorksheet("Change history");
  assert.equal(history.getCell("C2").value, "old.pdf");
  assert.equal(history.getCell("B3").value, "Figure changed");
  assert.match(
    history.getCell("C3").value,
    /Before: Electricity: 900 kWh.*\nAfter: .*1,000 kWh.*old\.pdf/,
  );
  assert.equal(history.getCell("C4").value, "not json");
});

test("a workbook with example documents says so and never looks final", async () => {
  const { detail, checks } = await sample();
  const example = { ...detail, documents: detail.documents.map((d) => ({ ...d, example: true })) };
  const pack = await buildPack(example, checks, events);
  assert.match(pack.name, /-EXAMPLE\.xlsx$/);
  assert.match((await open(pack)).getWorksheet("Summary").getCell("A3").value, /^EXAMPLE ONLY/);
});

test("a workbook without documents stays a draft even when everything is explained", async () => {
  const { detail } = await sample();
  const empty = { ...detail, documents: [], records: [] };
  const pack = await buildPack(empty, [], events);
  assert.match(pack.name, /-DRAFT\.xlsx$/);
});
