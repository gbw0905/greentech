import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STORAGE_PATH,
  downloadName,
  moveItem,
  savePublicationInput,
  slugify,
  uploadRequestInput,
} from "../src/features/admin/publications-contracts.ts";
import { previewLine } from "../src/features/insights/publications.ts";

const path = "gbw-08001/0b7f5a7e-3c1d-4f4e-9b2a-1d2c3e4f5a6b.pdf";

test("slugify turns a title into a link name", () => {
  assert.equal(
    slugify("Biofuel for Climate Mitigation and Energy Diversification in Bangladesh"),
    "biofuel-for-climate-mitigation-and-energy-diversification-in-bangladesh",
  );
  assert.equal(slugify("  Ethanol — Brésil 2027!  "), "ethanol-bresil-2027");
  assert.ok(slugify("x ".repeat(100)).length <= 80);
  assert.ok(!slugify("a".repeat(79) + " b").endsWith("-"));
});

test("storage paths must be server-made slug/uuid.ext paths", () => {
  assert.ok(STORAGE_PATH.test(path));
  assert.ok(!STORAGE_PATH.test("../secret.pdf"));
  assert.ok(!STORAGE_PATH.test("gbw-08001/report.pdf"));
  assert.ok(!STORAGE_PATH.test("other-bucket/" + path));
});

test("uploads only accept the right file types per role", () => {
  assert.ok(
    uploadRequestInput.safeParse({
      slug: "gbw-08001",
      files: [
        { role: "file", contentType: "application/pdf" },
        { role: "cover", contentType: "image/jpeg" },
      ],
    }).success,
  );
  assert.ok(
    !uploadRequestInput.safeParse({
      slug: "gbw-08001",
      files: [{ role: "cover", contentType: "application/pdf" }],
    }).success,
  );
  assert.ok(
    !uploadRequestInput.safeParse({
      slug: "Bad Slug",
      files: [{ role: "file", contentType: "application/pdf" }],
    }).success,
  );
});

test("save input trims text, blanks become null and paths are checked", () => {
  const parsed = savePublicationInput.parse({
    slug: " GBW-08001 ",
    title: "  A report ",
    reportNumber: "  ",
    summary: "",
    publishedOn: "2026-12-08",
    filePath: path,
  });
  assert.equal(parsed.slug, "gbw-08001");
  assert.equal(parsed.title, "A report");
  assert.equal(parsed.reportNumber, null);
  assert.equal(parsed.summary, null);
  assert.equal(parsed.id, null);
  assert.equal(parsed.isPublished, false);
  assert.ok(
    !savePublicationInput.safeParse({
      slug: "x",
      title: "x",
      publishedOn: "2026-12-08",
      filePath: "../../etc/passwd",
    }).success,
  );
  assert.ok(
    !savePublicationInput.safeParse({ slug: "x", title: " ", publishedOn: "2026-12-08" }).success,
  );
});

test("download names are safe PDF file names", () => {
  assert.equal(downloadName("Report_GBW_08001.pdf"), "Report_GBW_08001.pdf");
  assert.equal(downloadName("My report (final).PDF"), "My_report_final.pdf");
  assert.equal(downloadName("???"), "report.pdf");
});

test("moveItem swaps neighbours and ignores moves past either end", () => {
  assert.deepEqual(moveItem(["a", "b", "c"], 1, "up"), ["b", "a", "c"]);
  assert.deepEqual(moveItem(["a", "b", "c"], 1, "down"), ["a", "c", "b"]);
  assert.deepEqual(moveItem(["a", "b"], 0, "up"), ["a", "b"]);
  assert.deepEqual(moveItem(["a", "b"], 1, "down"), ["a", "b"]);
  assert.deepEqual(moveItem(["a"], -1, "down"), ["a"]);
});

test("preview line matches the number of free pages", () => {
  assert.equal(previewLine(3), "The first 3 pages are available as a preview.");
  assert.equal(previewLine(1), "The first page is available as a preview.");
  assert.equal(previewLine(null), "A preview of this report is available.");
});
