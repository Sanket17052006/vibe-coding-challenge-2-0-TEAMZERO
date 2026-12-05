import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

async function loadModule(path, name) {
  const source = (await readFile(new URL(path, import.meta.url), "utf8")).replaceAll(/from\s+["']([^"']+)\.ts["']/g, 'from "$1.js"');
  const js = ts.transpile(source, { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 });
  const url = `data:text/javascript;base64,${Buffer.from(js).toString("base64")}`;
  return import(url);
}

const assistant = await loadModule("../lib/domain/scouting/football-assistant.ts", "scout-assistant");
const row = (overrides = {}) => ({ playerId: "p1", name: "Player One", position: "CDM", appearances: 3, minutes: 270, recoveries: 12, duels: 10, duelsWon: 7, interceptions: 6, tackles: 5, tacklesWon: 4, passes: 50, completedPasses: 40, saves: 0, ...overrides });

test("DM prompt selects defensive-midfield traits and explains ranking", () => {
  const parsed = assistant.parseFootballScoutRequest("DM recoveries duels");
  assert.equal(parsed.position, "CDM");
  assert.deepEqual(parsed.priorities, ["recoveries", "duels"]);
  const result = assistant.rankFootballScoutCandidates([row(), row({ playerId: "p2", name: "Player Two", recoveries: 6, duelsWon: 4 })], "DM recoveries duels");
  assert.equal(result.candidates[0].playerId, "p1");
  assert.match(result.criteria.explanation, /recoveries per 90 and duel win rate/);
  assert.equal(result.candidates[0].strengths.length, 2);
});

test("small samples remain unavailable rather than becoming zero rates", () => {
  const result = assistant.rankFootballScoutCandidates([row({ minutes: 45, duels: 2, tackles: 1 })], "DM recoveries duels tackles");
  assert.equal(result.candidates[0].evidence.find((entry) => entry.key === "recoveries").value, null);
  assert.equal(result.candidates[0].evidence.find((entry) => entry.key === "duels").value, null);
  assert.equal(result.noComparableData, true);
});
