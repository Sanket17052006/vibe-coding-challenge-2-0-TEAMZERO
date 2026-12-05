import test from "node:test";
import assert from "node:assert/strict";
import { SPORTS, isSupportedSport } from "../lib/sports.ts";
import { migrateLegacySports, legacySportMigrationReport } from "../lib/domain/shared/sport-migration.ts";
import { validateCricketProfile, validateFootballProfile } from "../lib/validation/sport-profiles.ts";
import { isEligibleForTeam, isAgeEligibleForTeam, validJerseyNumber } from "../lib/domain/shared/team-rules.ts";

const profileContext = { id: "profile-1", academyId: "academy-1", playerId: "player-1", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-02T00:00:00.000Z" };

test("the catalogue accepts only exact canonical Cricket and Football labels", () => {
  assert.deepEqual([...SPORTS].sort(), ["Cricket", "Football"]);
  assert.equal(isSupportedSport("Cricket"), true);
  assert.equal(isSupportedSport("Football"), true);
  for (const value of ["Badminton", "cricket", " football", "Football ", null, 4, {}]) assert.equal(isSupportedSport(value), false);
});

test("legacy sport migration retains users, supported records and archives unsupported records idempotently", () => {
  const input = {
    academies: [{ id: "academy-1", name: "A", location: "", code: "A", sports: ["Cricket", "Badminton"] }],
    users: [{ id: "user-1", academyId: "academy-1", username: "u", displayName: "U", role: "coach", status: "active", passwordHash: "", passwordSalt: "", createdAt: "2026-01-01" }],
    players: [{ id: "player-1", academyId: "academy-1", name: "P", age: 15, sport: "Cricket", sports: ["Cricket", "Badminton"], position: "Forward", active: true, createdAt: "2026-01-01" }],
    sessions: [{ id: "session-cricket", academyId: "academy-1", date: "2026-01-01", sport: "Cricket", playerIds: ["player-1"], status: "closed", attendance: [{ playerId: "player-1", status: "Present" }], createdAt: "2026-01-01" }, { id: "session-badminton", academyId: "academy-1", date: "2026-01-01", sport: "Badminton", playerIds: [], status: "closed", attendance: [], createdAt: "2026-01-01" }],
    matches: [{ id: "match-badminton", academyId: "academy-1", date: "2026-01-01", sport: "Badminton", opponent: "B", status: "played", scores: [{ playerId: "player-1", value: 4 }], createdAt: "2026-01-01" }],
    trials: [{ id: "trial-badminton", academyId: "academy-1", playerId: "player-1", sport: "Badminton", scoutId: "s", scoutName: "S", status: "active", createdAt: "2026-01-01" }],
    auditEvents: [{ id: "audit-1", academyId: "academy-1", actorId: "user-1", action: "old", targetId: "x", details: {}, createdAt: "2026-01-01" }],
    authTokens: [],
  };
  const once = migrateLegacySports(structuredClone(input));
  const twice = migrateLegacySports(structuredClone(once));
  assert.equal(once.schemaVersion, 2);
  assert.equal(once.users[0].id, "user-1");
  assert.equal(once.players[0].sports.length, 1);
  assert.equal(once.players[0].position, "Forward");
  assert.deepEqual(once.sessions.map((row) => row.id), ["session-cricket"]);
  assert.equal(once.matches.length, 0);
  assert.equal(once.trials.length, 0);
  assert.equal(once.auditEvents[0].id, "audit-1");
  assert.ok(once.legacySportRecords.some((row) => row.sourceCollection === "matches" && row.record.scores[0].value === 4));
  assert.equal(twice.legacySportRecords.length, once.legacySportRecords.length);
  assert.equal(legacySportMigrationReport(input).archivedCount, once.legacySportRecords.length);
});

test("Cricket profile validation handles conditional roles, optional values and boundaries", () => {
  const base = { primaryRole: "batter", secondaryRoles: [], battingHand: "unknown", battingPreferences: ["opener"], bowlingArm: "not_applicable", wicketkeeper: true, preferredFormats: ["T20"], jerseyNumber: "999", experienceYears: 0 };
  const valid = validateCricketProfile(base, profileContext);
  assert.equal(valid.ok, true);
  if (valid.ok) { assert.equal(valid.value.jerseyNumber, 999); assert.equal(valid.value.experienceYears, 0); }
  assert.equal(validateCricketProfile({ ...base, jerseyNumber: " " }, profileContext).ok, false);
  assert.equal(validateCricketProfile({ ...base, secondaryRoles: ["batter"] }, profileContext).ok, false);
  assert.equal(validateCricketProfile({ ...base, primaryRole: "bowler", bowlingStyle: "fast" }, profileContext).ok, false);
  assert.equal(validateCricketProfile({ ...base, primaryRole: "bowler", bowlingArm: "right", bowlingStyle: "fast" }, profileContext).ok, true);
});

test("Football profile validation preserves non-specific history and enforces goalkeeper capability", () => {
  const base = { primaryPosition: "CM", secondaryPositions: ["LW"], preferredFoot: "both", goalkeeper: false, preferredFormats: ["7v7"], jerseyNumber: 1, experienceYears: 80, legacyPosition: "Forward" };
  const valid = validateFootballProfile(base, profileContext);
  assert.equal(valid.ok, true);
  if (valid.ok) assert.equal(valid.value.legacyPosition, "Forward");
  assert.equal(validateFootballProfile({ ...base, primaryPosition: "GK" }, profileContext).ok, false);
  assert.equal(validateFootballProfile({ ...base, primaryPosition: "ST", secondaryPositions: ["ST"] }, profileContext).ok, false);
  assert.equal(validateFootballProfile({ ...base, experienceYears: 81 }, profileContext).ok, false);
});

test("team eligibility is academy- and sport-scoped and jersey boundaries are explicit", () => {
  const player = { id: "player-1", academyId: "academy-1", active: true, age: 13, sport: "Football", sports: ["Football"] };
  const team = { id: "team-1", academyId: "academy-1", active: true, ageCategory: "U-14", sport: "Cricket" };
  assert.equal(isEligibleForTeam(player, team, "academy-1"), false);
  assert.equal(isEligibleForTeam({ ...player, sports: ["Cricket", "Football"] }, team, "academy-1"), true);
  assert.equal(isEligibleForTeam({ ...player, academyId: "academy-2", sports: ["Cricket"] }, team, "academy-1"), false);
  assert.equal(isAgeEligibleForTeam(13, "U-14"), true);
  assert.equal(isAgeEligibleForTeam(14, "Under 14"), false);
  assert.equal(isAgeEligibleForTeam(16, "Senior"), true);
  assert.equal(validJerseyNumber(0), true);
  assert.equal(validJerseyNumber(999), true);
  assert.equal(validJerseyNumber(1000), false);
  assert.equal(validJerseyNumber(1.2), false);
});
