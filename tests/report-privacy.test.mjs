import test from "node:test";
import assert from "node:assert/strict";
import { csvCell, csvDocument } from "../lib/domain/reports/csv.ts";
import { canScoutPlayer } from "../lib/privacy.ts";
import { readinessSnapshot } from "../lib/domain/readiness.ts";
import { sportStatsForPlayer } from "../lib/readiness.ts";
import { isScoutEligibleForSport } from "../lib/domain/scouting/eligibility.ts";

test("CSV escapes cells, protects spreadsheet formulas and preserves numeric negatives", () => {
  assert.equal(csvCell('A,"B"'), '"A,""B"""');
  assert.equal(csvCell("=SUM(A1:A2)"), "\"'=SUM(A1:A2)\"");
  assert.equal(csvCell(-2), '"-2"');
  assert.equal(csvDocument([["name", "value"], ["Player", 2]]), '"name","value"\r\n"Player","2"\r\n');
});

test("scouting requires active adults until verified guardian consent exists", () => {
  assert.equal(canScoutPlayer({ active: true, age: 18 }), true);
  assert.equal(canScoutPlayer({ active: true, age: 17 }), false);
  assert.equal(canScoutPlayer({ active: false, age: 25 }), false);
  assert.equal(canScoutPlayer({ active: true, age: Number.NaN }), false);
});

test("readiness reports separate recorded development, unknown medical availability and explainable scouting rules", () => {
  const player = { id: "p1", academyId: "a1", name: "Player", age: 20, sport: "Football", active: true };
  const sessions = [1, 2].map((n) => ({ id: `s${n}`, academyId: "a1", date: `2026-01-0${n}`, sport: "Football", playerIds: ["p1"], status: "closed", attendance: [{ playerId: "p1", status: "Present" }], createdAt: "2026-01-01" }));
  const matches = [1, 2].map((n) => ({ id: `m${n}`, academyId: "a1", date: `2026-01-0${n}`, sport: "Football", opponent: "Club", status: "played", scores: [{ playerId: "p1", value: n }], createdAt: "2026-01-01" }));
  const assessment = { id: "d1", academyId: "a1", playerId: "p1", sport: "Football", role: "midfield", category: "technical", metric: "pass", value: 5, observedAt: "2026-01-01", visibility: "coach_player", actorId: "c1" };
  const snapshot = readinessSnapshot({ player, sport: "Football", sessions, matches, assessments: [assessment], goals: [] });
  assert.equal(snapshot.developmentalReadiness.status, "coach-review");
  assert.equal(snapshot.medicalAvailability.status, "unknown");
  assert.equal(snapshot.scoutingSuitability.status, "eligible");
  assert.equal(snapshot.scoutingSuitability.criteria.attendancePercent, 100);
});

test("Cricket score-sheet match records drive the same readiness in player stats and scouting", () => {
  const player = { id: "p1", academyId: "a1", name: "Priya", age: 20, sport: "Cricket", sports: ["Cricket"], active: true };
  const sessions = [1, 2, 3, 4].map((n) => ({ id: `s${n}`, academyId: "a1", date: `2026-01-0${n}`, sport: "Cricket", playerIds: ["p1"], status: "closed", attendance: [{ playerId: "p1", status: n === 4 ? "Absent" : "Present" }], createdAt: "2026-01-01" }));
  const matches = [1, 2].map((n) => ({ id: `m${n}`, academyId: "a1", date: `2026-02-0${n}`, sport: "Cricket", opponent: "Club", status: "played", scores: [{ playerId: "p1", value: 40 + n, stats: { runs: 40 + n } }], createdAt: "2026-01-01" }));

  const playerStat = sportStatsForPlayer(player, sessions, matches)[0];
  const snapshot = readinessSnapshot({ player, sport: "Cricket", sessions, matches, assessments: [], goals: [] });
  assert.equal(playerStat.attendance, 75);
  assert.equal(playerStat.matches, 2);
  assert.equal(playerStat.status, "Ready");
  assert.equal(snapshot.scoutingSuitability.status, "eligible");
  assert.equal(snapshot.scoutingSuitability.criteria.attendancePercent, playerStat.attendance);
  assert.equal(snapshot.scoutingSuitability.criteria.completedMatches, playerStat.matches);
});

test("a Cricket result for another sport or an unplayed match does not affect Cricket readiness", () => {
  const player = { id: "p1", academyId: "a1", name: "Priya", age: 20, sport: "Cricket", sports: ["Cricket"], active: true };
  const sessions = [1, 2, 3, 4].map((n) => ({ id: `s${n}`, academyId: "a1", date: `2026-01-0${n}`, sport: "Cricket", playerIds: ["p1"], status: "closed", attendance: [{ playerId: "p1", status: "Present" }], createdAt: "2026-01-01" }));
  const matches = [
    { id: "football", academyId: "a1", date: "2026-02-01", sport: "Football", opponent: "Club", status: "played", scores: [{ playerId: "p1", value: 10 }], createdAt: "2026-01-01" },
    { id: "scheduled", academyId: "a1", date: "2026-02-02", sport: "Cricket", opponent: "Club", status: "scheduled", scores: [{ playerId: "p1", value: 10 }], createdAt: "2026-01-01" },
  ];
  const playerStat = sportStatsForPlayer(player, sessions, matches)[0];
  const snapshot = readinessSnapshot({ player, sport: "Cricket", sessions, matches, assessments: [], goals: [] });
  assert.equal(playerStat.matches, 0);
  assert.equal(playerStat.status, "Developing");
  assert.equal(snapshot.scoutingSuitability.criteria.completedMatches, playerStat.matches);
  assert.equal(snapshot.scoutingSuitability.status, "not-eligible");
});

test("Scout eligibility follows Ready status per sport and excludes players still developing", () => {
  const sessions = [1, 2, 3, 4].map((n) => ({ id: `s${n}`, academyId: "a1", date: `2026-01-0${n}`, sport: "Football", playerIds: ["kaif"], status: "closed", attendance: [{ playerId: "kaif", status: n === 4 ? "Absent" : "Present" }], createdAt: "2026-01-01" }));
  const matches = [1, 2].map((n) => ({ id: `m${n}`, academyId: "a1", date: `2026-02-0${n}`, sport: "Football", opponent: "Club", status: "played", scores: [{ playerId: "kaif", value: 1 }], createdAt: "2026-01-01" }));
  const kaif = { id: "kaif", academyId: "a1", name: "Kaif", age: 20, sport: "Football", sports: ["Football"], active: true };
  const shanks = { id: "shanks", academyId: "a1", name: "Shanks", age: 20, sport: "Cricket", sports: ["Cricket"], active: true };
  assert.equal(isScoutEligibleForSport(kaif, "Football", sessions, matches), true);
  assert.equal(isScoutEligibleForSport(kaif, "Cricket", sessions, matches), false);
  assert.equal(isScoutEligibleForSport(shanks, "Cricket", [], []), false);
});
