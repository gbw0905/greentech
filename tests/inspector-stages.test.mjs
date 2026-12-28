import assert from "node:assert/strict";
import test from "node:test";
import { checklistFor } from "../src/features/inspector/checklist.ts";
import { PATHWAYS } from "../src/features/inspector/pathways.ts";
import { PROGRAM_IDS } from "../src/features/inspector/programs.ts";
import { STAGES } from "../src/features/inspector/stages.ts";

test("every input of every pathway is shown in exactly one lifecycle stage", () => {
  assert.equal(STAGES.length, 8);
  for (const { id: pathwayId } of PATHWAYS)
    for (const program of PROGRAM_IDS)
      for (const { key } of checklistFor({ pathwayId, program }))
        assert.equal(
          STAGES.filter(({ keys }) => keys.includes(key)).length,
          1,
          `${pathwayId}: ${key}`,
        );
});
