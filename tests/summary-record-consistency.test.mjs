import test from "node:test";
import assert from "node:assert/strict";
import { getMatchSummaryStatFields } from "../lib/sports.ts";
import { cricketPlayerMetrics } from "../lib/domain/cricket/metrics.ts";
import { footballPlayerMetrics } from "../lib/domain/football/metrics.ts";
import { runStatQuery } from "../lib/domain/scouting/stat-query.ts";

test("aggregate score sheets expose only the agreed summary fields per sport", () => {
  assert.deepEqual(getMatchSummaryStatFields("Cricket").map((field) => field.key), ["wickets", "catches", "runOuts"]);
  assert.deepEqual(getMatchSummaryStatFields("Football").map((field) => field.key), ["assists", "yellowCards", "redCards"]);
});

test("Cricket aggregate scores feed runs and fielding totals without inventing strike rate", () => {
  const matches = [{ id: "c1", sport: "Cricket", status: "played", date: "2026-12-01", opponent: "Rivals", scores: [{ playerId: "p1", value: 42, stats: { wickets: 1, catches: 2, runOuts: 1 } }] }];
  const metrics = cricketPlayerMetrics(matches, { playerId: "p1" });
  assert.equal(metrics.legacy[0].score, 42);
  assert.equal(metrics.legacy[0].stats.wickets, 1);
  assert.equal(metrics.legacy[0].stats.catches, 2);
  assert.equal(metrics.legacy[0].stats.runOuts, 1);
  assert.equal(metrics.batting.runs.value, 0, "manual summary runs are not presented as event-derived innings runs");
  assert.equal(metrics.batting.strikeRate.value, null);
  assert.equal(metrics.batting.strikeRate.availability, "insufficient-data");
});

test("Football aggregate scores and discipline feed career and scouting totals", () => {
  const matches = [{ id: "f1", sport: "Football", status: "played", date: "2026-12-01", opponent: "Rivals", scores: [{ playerId: "p1", value: 2, stats: { assists: 1, yellowCards: 1, redCards: 0 } }] }];
  const metrics = footballPlayerMetrics(matches, { playerId: "p1" });
  assert.equal(metrics.legacyScore.value, 2);
  assert.equal(metrics.attack.goals, 0, "coach-entered summary is not mislabeled as event-derived goals");
  assert.equal(metrics.minutes.availability, "insufficient-data");
  assert.equal(metrics.recent[0].source, "coach-entered-legacy");
  const query = runStatQuery({ query: "Football coach-recorded player score", players: [{ id: "p1", name: "Player", age: 20, sport: "Football", sports: ["Football"], active: true }], matches, sessions: [], sports: ["Football"] });
  assert.equal(query.rows[0].value, 2);
  assert.equal(query.rows[0].source, "coach-entered match summary");
});

test("scouting query results honor Ready-by-sport filtering", () => {
  const players = [
    { id: "ready", name: "Ready", sport: "Cricket", sports: ["Cricket"], active: true },
    { id: "developing", name: "Developing", sport: "Cricket", sports: ["Cricket"], active: true },
  ];
  const result = runStatQuery({ query: "ready Cricket players with most matches", players, matches: [{ id: "c1", sport: "Cricket", status: "played", date: "2026-12-01", opponent: "Rivals", scores: [{ playerId: "ready", value: 50 }, { playerId: "developing", value: 90 }] }], sessions: [], sports: ["Cricket"], readyPlayerSports: ["ready:Cricket"] });
  assert.deepEqual(result.rows.map((row) => row.playerId), ["ready"]);
});
