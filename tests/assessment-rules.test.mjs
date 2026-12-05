import test from "node:test";
import assert from "node:assert/strict";
import { ASSESSMENT_DICTIONARY, assessmentTemplate } from "../lib/domain/assessment-rules.ts";
test("assessment templates distinguish sport, position and youth age bands without inventing rankings", () => {
  assert.equal(assessmentTemplate("Cricket", "bowler", 12).ageBand, "under_13");
  assert.ok(assessmentTemplate("Cricket", "bowler", 16).metrics.some((m) => m.id === "bowling_control"));
  assert.ok(assessmentTemplate("Football", "GK", 20).metrics.some((m) => m.id === "keeper_handling"));
  for (const dictionary of Object.values(ASSESSMENT_DICTIONARY)) { assert.equal(new Set(dictionary.map((m) => m.id)).size, dictionary.length); for (const metric of dictionary) assert.ok(metric.max > metric.min); }
});
