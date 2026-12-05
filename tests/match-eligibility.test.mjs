import test from "node:test";
import assert from "node:assert/strict";
import { getEligibleMatchPlayers, validateMatchLineup } from "../lib/domain/match-eligibility.ts";

const match = { id: "m1", academyId: "a1", date: "2026-11-01", sport: "Cricket", opponent: "Godda United", status: "scheduled", scores: [], createdAt: "2026-01-01" };
const session = { id: "s1", academyId: "a1", date: match.date, sport: "Cricket", playerIds: ["cricket-present", "cricket-absent", "football-present", "archived"], status: "closed", attendance: [
  { playerId: "cricket-present", status: "Present" },
  { playerId: "cricket-absent", status: "Absent" },
  { playerId: "football-present", status: "Present" },
  { playerId: "archived", status: "Present" },
], createdAt: "2026-11-01T08:00:00.000Z" };
const players = [
  { id: "cricket-present", academyId: "a1", name: "Priya", age: 22, sport: "Cricket", sports: ["Cricket"], active: true, createdAt: "2026-01-01" },
  { id: "cricket-absent", academyId: "a1", name: "Ravi", age: 22, sport: "Cricket", sports: ["Cricket"], active: true, createdAt: "2026-01-01" },
  { id: "football-present", academyId: "a1", name: "Aarav", age: 18, sport: "Football", sports: ["Football"], active: true, createdAt: "2026-01-01" },
  { id: "archived", academyId: "a1", name: "Archived", age: 22, sport: "Cricket", sports: ["Cricket"], active: false, createdAt: "2026-01-01" },
  { id: "other-academy", academyId: "a2", name: "Other", age: 22, sport: "Cricket", sports: ["Cricket"], active: true, createdAt: "2026-01-01" },
];

test("only active Cricket players marked present on the matching closed session are selectable", () => {
  assert.deepEqual(getEligibleMatchPlayers(match, session, players).map((player) => player.id), ["cricket-present"]);
});

test("wrong date, sport, academy, or an open session yields no selectable players", () => {
  assert.deepEqual(getEligibleMatchPlayers(match, { ...session, date: "2026-11-02" }, players), []);
  assert.deepEqual(getEligibleMatchPlayers(match, { ...session, sport: "Football" }, players), []);
  assert.deepEqual(getEligibleMatchPlayers(match, { ...session, academyId: "a2" }, players), []);
  assert.deepEqual(getEligibleMatchPlayers(match, { ...session, status: "open" }, players), []);
  assert.deepEqual(getEligibleMatchPlayers(match, undefined, players), []);
});

test("legacy player records without a sports array fall back to their primary sport", () => {
  const legacyPlayer = { ...players[0], id: "legacy-cricket", sports: undefined };
  const legacySession = { ...session, playerIds: [...session.playerIds, legacyPlayer.id], attendance: [...session.attendance, { playerId: legacyPlayer.id, status: "Present" }] };
  assert.deepEqual(getEligibleMatchPlayers(match, legacySession, [...players, legacyPlayer]).map((player) => player.id), ["cricket-present", "legacy-cricket"]);
});

test("lineups validate against the fixture sport and academy", () => {
  const cricketFixture = { ...match };
  assert.equal(validateMatchLineup(["cricket-present"], cricketFixture, "a1", players), null);
  assert.match(validateMatchLineup(["football-present"], cricketFixture, "a1", players), /active Cricket players/);
  assert.match(validateMatchLineup(["other-academy"], cricketFixture, "a1", players), /this academy only/);
  assert.match(validateMatchLineup(Array.from({ length: 12 }, (_, index) => `player-${index}`), cricketFixture, "a1", players), /up to eleven Cricket players/);
});
