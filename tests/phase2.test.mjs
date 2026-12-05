import test from "node:test";
import assert from "node:assert/strict";
import { trialPool, trialReservation, trialSquadSize } from "../lib/domain/scouting/trial-squad.ts";
import { parseStatQuery } from "../lib/domain/scouting/stat-query.ts";

const players = Array.from({ length: 8 }, (_, i) => ({ id: "p" + i, academyId: "a", sport: "Cricket", name: "Player " + i, active: true }));
const sessions = [0, 1, 2, 3].map(i => ({
  academyId: "a", sport: "Cricket", status: "closed", playerIds: players.map(player => player.id),
  attendance: players.map(player => ({ playerId: player.id, status: i === 3 || i === 2 && player.id === "p7" ? "Absent" : "Present" })),
}));
const matches = [0, 1].map(i => ({
  id: "m" + i, academyId: "a", sport: "Cricket", status: "played",
  scores: players.map((player, j) => ({ playerId: player.id, value: j === 6 ? null : j * 10 + i })),
}));
const squad = { id: "s1", academyId: "a", sport: "Cricket", date: "2026-12-07" };

test("trial ranking selects five Ready players at exactly 75% and supports short pools", () => {
  const state = { players, sessions, matches: [...matches, matches[0]] };
  const ready = trialPool(state, squad).filter(row => row.ready);
  assert.deepEqual(ready.slice(0, trialSquadSize).map(row => row.player.id), ["p5", "p4", "p3", "p2", "p1"]);
  assert.equal(ready[0].score.average, 50.5);
  assert.equal(ready[0].score.scoredMatches, 2);
  assert.equal(ready[5].score.average, 0.5);
  assert.equal(ready.at(-1).score.average, null);
  assert.equal(trialPool({ ...state, players: players.slice(0, 4) }, squad).filter(row => row.ready).length, 4);
});

test("trial reservations apply across sports on the same date only", () => {
  const state = { trialSquads: [{ ...squad, selectedIds: ["p1"] }] };
  const other = { ...squad, id: "s2", sport: "Football" };
  assert.equal(trialReservation(state, other, "p1")?.id, "s1");
  assert.equal(trialReservation(state, { ...other, date: "2026-12-08" }, "p1"), undefined);
  assert.equal(trialReservation(state, squad, "p1"), undefined);
});

test("query parsing keeps ranking, inclusive ranges and OR alternatives distinct", () => {
  const query = parseStatQuery("Top five Football players by assists with goals between 2 and 8 or at least 500 minutes");
  assert.equal(query.metric, "assists");
  assert.equal(query.top, 5);
  assert.deepEqual(query.conditionGroups.map(group => group.map(condition => condition.metric)), [["goals"], ["minutes"]]);
  assert.equal(query.conditions[0].maximum, 8);
  assert.equal(parseStatQuery("Football players with at least 2 trophies").unsupported.length, 1);
});

test("ranking metric does not override the metric named in a qualification", () => {
  const strikeRate = parseStatQuery("Highest strike rate with at least 100 balls faced");
  assert.equal(strikeRate.metric, "strikeRate");
  assert.equal(strikeRate.conditions[0].metric, "ballsFaced");
  const football = parseStatQuery("Top five Football players by goals with at least 3 assists");
  assert.equal(football.metric, "goals");
  assert.equal(football.conditions[0].metric, "assists");
});
