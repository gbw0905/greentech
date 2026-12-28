import assert from "node:assert/strict";
import test from "node:test";
import { blockedBy, finishedSteps } from "../src/features/inspector/steps.ts";

const document = (id, more = {}) => ({ id, name: `${id}.pdf`, ...more });
const record = (documentId) => ({ id: `figure-${documentId}`, documentId });
const file = (documents, records) => ({ file: {}, documents, records });
const gap = [{ resolved: false, issues: ["months_missing"] }];
const wrongTotal = (issue) => [{ resolved: false, issues: ["months_missing", issue] }];
const resolved = [{ resolved: true, issues: ["duplicate"] }];

test("a file without scanned documents stays at Evidence", () => {
  for (const detail of [
    file([], []),
    file([document("a")], []),
    file([document("a"), document("b")], [record("a")]),
    file([document("a", { nothingFound: true })], []),
  ]) {
    const finished = finishedSteps(detail, resolved);
    assert.equal(blockedBy("evidence", finished), undefined);
    assert.equal(blockedBy("check", finished), "evidence");
    assert.equal(blockedBy("pack", finished), "evidence");
  }
});

test("the Excel file opens with a gap, but not while a total may be wrong", () => {
  const detail = file([document("a"), document("b", { nothingFound: true })], [record("a")]);
  assert.equal(blockedBy("pack", finishedSteps(detail, gap)), undefined);
  for (const issue of ["duplicate", "overlap", "wrong_unit"]) {
    const finished = finishedSteps(detail, wrongTotal(issue));
    assert.equal(blockedBy("check", finished), undefined);
    assert.equal(blockedBy("pack", finished), "check");
  }
  assert.equal(blockedBy("pack", finishedSteps(detail, resolved)), undefined);
});

test("a file that is not saved yet has only Setup open", () => {
  assert.equal(blockedBy("setup", []), undefined);
  assert.equal(blockedBy("evidence", []), "setup");
});
