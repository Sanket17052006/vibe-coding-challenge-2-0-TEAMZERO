import test from "node:test";
import assert from "node:assert/strict";
import { formatPlayerSpecialty, getPlayerSports, matchesPlayerQuery, normalizePlayerSearchText } from "../lib/player-display.ts";

test("player sport filtering uses declared sports and primary sport as a reliable fallback", () => {
  assert.deepEqual(getPlayerSports({ sport: "Cricket", sports: [] }), ["Cricket"]);
  assert.deepEqual(getPlayerSports({ sport: "Football", sports: ["Cricket"] }), ["Cricket"]);
  assert.deepEqual(getPlayerSports({ sport: "Cricket", sports: ["Cricket", "Cricket", "Other"] }), ["Cricket"]);
});

test("specialty labels and search normalize underscores and hyphens", () => {
  const player = { id: "C-1", name: "Poonam Kisku", sport: "Cricket", sports: [], position: "spin_bowler", sportStats: [{ sport: "Cricket", attendance: 80, matches: 2, status: "Ready" }] };
  assert.equal(formatPlayerSpecialty("spin_bowler"), "Spin bowler");
  assert.equal(formatPlayerSpecialty("all_rounder"), "All-rounder");
  assert.equal(formatPlayerSpecialty("CDM"), "CDM");
  assert.equal(normalizePlayerSearchText("spin-bowler"), "spin bowler");
  assert.equal(matchesPlayerQuery(player, "Cricket spin bowler"), true);
  assert.equal(matchesPlayerQuery(player, "Football spin bowler"), false);
  assert.equal(matchesPlayerQuery(player, "Cricket Ready 75% 2 matches"), true);
});
