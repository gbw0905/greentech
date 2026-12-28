import assert from "node:assert/strict";
import test from "node:test";
import {
  EXAMPLE_YEAR,
  exampleDocuments,
  exampleFiles,
} from "../src/features/civanta/fill/example-documents.ts";
import {
  canFill,
  checklistOf,
  periodOf,
  reviewFigures,
} from "../src/features/civanta/fill/values.ts";
import { convert } from "../src/features/inspector/checklist.ts";
import { PATHWAYS } from "../src/features/inspector/pathways.ts";

const pathways = PATHWAYS.filter(({ id }) => canFill(id));
const two = (value) => String(value).padStart(2, "0");
const records = (documents) =>
  documents.flatMap(({ name, readings }) =>
    readings.map(({ month, ...reading }, index) => ({
      ...reading,
      id: `${name}-${index}`,
      documentId: name,
      periodStart: `${EXAMPLE_YEAR}-${two(month)}-01`,
      periodEnd: new Date(Date.UTC(EXAMPLE_YEAR, month, 0)).toISOString().slice(0, 10),
      location: "Page 1",
      sourceText: "",
      origin: "ai",
    })),
  );

test("every example figure has an input and a unit that pathway accepts", () => {
  for (const { id } of pathways) {
    const checklist = checklistOf(id);
    const documents = exampleDocuments(id);
    assert.ok(documents.length >= 2, id);
    assert.equal(new Set(documents.map(({ name }) => name)).size, documents.length, id);
    for (const record of records(documents)) {
      const item = checklist.find(({ key }) => key === record.inputKey);
      assert.ok(item, `${id}: ${record.inputKey}`);
      assert.ok(record.amount > 0, `${id}: ${record.inputKey}`);
      assert.notEqual(
        convert(1, record.unit, record.unit, item.kind),
        null,
        `${id}: ${record.unit}`,
      );
    }
  }
});

test("the examples give the Calculator a full year with nothing left out", () => {
  for (const { id } of pathways) {
    const read = records(exampleDocuments(id));
    const period = periodOf(id, read);
    assert.deepEqual(period, { start: "2025-01-01", end: "2025-12-31" }, id);
    const review = reviewFigures({ pathwayId: id, records: read, period, form: {} });
    assert.equal(review.leftOut.size, 0, id);
    assert.ok(review.proposals.find(({ field }) => field === "volume")?.value > 0, id);
    assert.ok(
      review.proposals.some(({ field }) => field === "kwh"),
      id,
    );
  }
});

test("each example is a real one-page PDF", async () => {
  const { PDFDocument } = await import("pdf-lib");
  for (const id of ["ethanol-corn", pathways.at(-1).id]) {
    for (const file of await exampleFiles(id)) {
      const pdf = await PDFDocument.load(await file.arrayBuffer());
      assert.equal(pdf.getPageCount(), 1);
      assert.match(file.name, /\.pdf$/);
      assert.ok(file.size > 1000 && file.size < 100_000, file.name);
    }
  }
});
