import test from "node:test";
import assert from "node:assert/strict";
import { createFootballRules, maximumFootballMinutes, periodBounds } from "../lib/domain/football/rules.ts";
import { appendFootballEvent, correctFootballEvent, createFootballMatch, deriveFootballMetrics, finishFootballMatch, startFootballMatch } from "../lib/domain/football/engine.ts";
import { footballPlayerMetrics } from "../lib/domain/football/metrics.ts";
import { shootoutStatus } from "../lib/domain/football/shootout.ts";

function fixture(overrides = {}) {
  const players = (side, ids) => ids.map((id) => ({ id: `${side}${id}`, name: `${side}${id}`, keeper: id === "1" }));
  const rules = createFootballRules("custom", { playersPerSide: 3, minimumPlayers: 3, periodMinutes: 10, maxSubstitutions: 3, ...overrides });
  return startFootballMatch(createFootballMatch({ rules, homeTeamName: "Home", awayTeamName: "Away", homeXI: players("h", ["1", "2", "3"]), awayXI: players("a", ["1", "2", "3"]), homeBench: players("h", ["4"]) }));
}
function event(state, values) {
  const team = values.team ?? "home";
  return appendFootballEvent(state, { clientEventId: values.clientEventId, type: values.type ?? "goal", team, playerId: values.playerId ?? `${team === "home" ? "h" : "a"}2`, period: "first_half", minute: values.minute ?? 5, ...values });
}

test("football goal events are idempotent and metrics use actual events with null zero denominators", () => {
  const initial = fixture();
  const goal = event(initial, { clientEventId: "g1", relatedPlayerId: "h3" }).state;
  assert.equal(event(goal, { clientEventId: "g1" }).duplicate, true);
  const metrics = deriveFootballMetrics(goal);
  assert.equal(metrics.score.home, 1);
  assert.equal(metrics.players.h2.goals, 1);
  assert.equal(metrics.players.h2.shotAccuracy, null);
  assert.equal(metrics.players.h3.assists, 1);
  assert.throws(() => event(goal, { clientEventId: "bad", playerId: "a2", team: "home" }), /registered match squad/);
});

test("own goals credit the opposition; sent-off players cannot record later actions", () => {
  let state = event(fixture(), { clientEventId: "og", type: "goal", playerId: "h2", ownGoal: true }).state;
  state = event(state, { clientEventId: "red", type: "red_card", playerId: "h3", minute: 6 }).state;
  assert.equal(deriveFootballMetrics(state).score.away, 1);
  assert.throws(() => event(state, { clientEventId: "after-red", type: "pass", playerId: "h3", minute: 7, outcome: "success" }), /sent-off/);
});

test("two yellows send off a player and invalid event coordinates are rejected", () => {
  let state = fixture();
  state = event(state, { clientEventId: "y1", type: "yellow_card", playerId: "h2" }).state;
  state = event(state, { clientEventId: "y2", type: "yellow_card", playerId: "h2", minute: 6 }).state;
  assert.equal(deriveFootballMetrics(state).players.h2.redCards, 1);
  assert.throws(() => event(state, { clientEventId: "after-yellows", type: "tackle", playerId: "h2", minute: 7, outcome: "success" }), /sent-off/);
  assert.throws(() => event(fixture(), { clientEventId: "bad-location", type: "shot", outcome: "on_target", location: { x: 1.1, y: 0.5 } }), /normalized coordinates/);
});

test("lineup, duration, and competition rule bounds are enforced", () => {
  const rules = createFootballRules("7v7");
  assert.throws(() => createFootballMatch({ rules, homeTeamName: "A", awayTeamName: "B", homeXI: [], awayXI: [] }), /starting lineups/);
  assert.throws(() => createFootballRules("custom", { playersPerSide: 12 }), /3 to 11/);
  assert.throws(() => finishFootballMatch(fixture(), 19), /live match/);
  assert.equal(finishFootballMatch(fixture(), 20).phase, "completed");
  assert.throws(() => createFootballRules("11v11", { minimumPlayers: 6 }), /fewer than seven/);
  const extraTimeRules = createFootballRules("11v11", { extraTime: true, extraTimePeriodMinutes: 15 });
  assert.equal(maximumFootballMinutes(extraTimeRules), 120);
  assert.deepEqual(periodBounds(extraTimeRules, "extra_second_half"), [105, 120]);
});

test("substitutions preserve the original roster and enforce participation intervals", () => {
  const initial = fixture();
  const changed = event(initial, { clientEventId: "sub1", type: "substitution", playerId: "h2", relatedPlayerId: "h4", minute: 7 }).state;
  assert.equal(changed.homeXI.length, 3);
  assert.equal(changed.participation.find((row) => row.playerId === "h2").intervals[0].endMinute, 7);
  assert.throws(() => event(changed, { clientEventId: "early", type: "pass", playerId: "h4", minute: 6, outcome: "success" }), /not eligible/);
  assert.equal(event(changed, { clientEventId: "later", type: "pass", playerId: "h4", minute: 8, outcome: "success" }).duplicate, false);
});

test("half-time substitutions do not consume configured live substitution opportunities", () => {
  const initial = fixture({ substitutionOpportunities: 0 });
  assert.throws(() => event(initial, { clientEventId: "live-sub", type: "substitution", playerId: "h2", relatedPlayerId: "h4", minute: 5 }), /opportunities/);
  const atHalfTime = event(initial, { clientEventId: "half-sub", type: "substitution", playerId: "h2", relatedPlayerId: "h4", period: "second_half", minute: 10, atHalfTime: true }).state;
  assert.equal(atHalfTime.phase, "live");
  assert.throws(() => event(initial, { clientEventId: "late-half-sub", type: "substitution", playerId: "h2", relatedPlayerId: "h4", period: "second_half", minute: 11, atHalfTime: true }), /half-time/);
});

test("audited historical correction replays the score and derived metrics", () => {
  const initial = fixture();
  let state = event(initial, { clientEventId: "correctable" }).state;
  state = finishFootballMatch(state, 20);
  const oldEvent = state.events[0];
  const corrected = correctFootballEvent(state, oldEvent.id, { ...oldEvent, ownGoal: true, relatedPlayerId: undefined }, "Corrected scorer after official review", "coach-1");
  assert.equal(deriveFootballMetrics(corrected).score.home, 0);
  assert.equal(deriveFootballMetrics(corrected).score.away, 1);
  assert.equal(corrected.corrections.length, 1);
});

test("career and recent Football metrics aggregate completed recorded matches with valid denominators", () => {
  let state = event(fixture(), { clientEventId: "career-goal" }).state;
  state = event(state, { clientEventId: "career-pass", type: "pass", playerId: "h2", relatedPlayerId: "h3", minute: 6, outcome: "success" }).state;
  state = finishFootballMatch(state, 20);
  const match = { id: "m1", academyId: "a1", date: "2026-01-01", sport: "Football", opponent: "Away", status: "played", scores: [], football: state, createdAt: "2026-01-01" };
  const metrics = footballPlayerMetrics([match], { playerId: "h2" });
  assert.equal(metrics.appearances, 1);
  assert.equal(metrics.attack.goals, 1);
  assert.equal(metrics.attack.goalsPer90.value, 4.5);
  assert.equal(metrics.passing.accuracy.value, 100);
  assert.equal(metrics.goalkeeping.saves, 0);
  const noSamples = footballPlayerMetrics([], { playerId: "h2" });
  assert.equal(noSamples.attack.shotAccuracy.value, null);
});

test("career metrics include saved coach-entered Football scores without calling them event goals", () => {
  const matches = [
    { id: "legacy-1", academyId: "a1", date: "2026-01-01", sport: "Football", opponent: "Away 1", status: "played", scores: [{ playerId: "h2", value: 2 }], createdAt: "2026-01-01" },
    { id: "legacy-2", academyId: "a1", date: "2026-01-08", sport: "Football", opponent: "Away 2", status: "played", scores: [{ playerId: "h2", value: 1 }], createdAt: "2026-01-08" },
    { id: "other-player", academyId: "a1", date: "2026-01-09", sport: "Football", opponent: "Away 3", status: "played", scores: [{ playerId: "h3", value: 7 }], createdAt: "2026-01-09" },
  ];
  const metrics = footballPlayerMetrics(matches, { playerId: "h2" });
  assert.equal(metrics.appearances, 2);
  assert.equal(metrics.legacyScore.value, 3);
  assert.equal(metrics.legacyScore.appearances, 2);
  assert.equal(metrics.attack.goals, 0);
  assert.deepEqual(metrics.provenance.coachEnteredMatchIds, ["legacy-1", "legacy-2"]);
  assert.equal(metrics.recent[0].source, "coach-entered-legacy");
  assert.equal(metrics.recent[0].score, 1);
});

test("shootout attempts alternate, rotate eligible takers and stop at mathematical completion", () => {
  let state = fixture({ shootout: true });
  const kick = (team, player, goal = true) => ({ clientEventId: `kick-${state.events.length}`, type: goal ? "goal" : "shot", outcome: goal ? undefined : "off_target", period: "shootout", minute: 20, penalty: true, team, playerId: `${team === "home" ? "h" : "a"}${player}` });
  assert.throws(() => appendFootballEvent(state, kick("home", "4")), /eligible on-pitch/);
  state = appendFootballEvent(state, kick("home", "1")).state;
  assert.throws(() => appendFootballEvent(state, kick("home", "2")), /alternately/);
  state = appendFootballEvent(state, kick("away", "1", false)).state;
  assert.throws(() => appendFootballEvent(state, kick("home", "1")), /before a player repeats/);
  assert.throws(() => finishFootballMatch(state, 20), /Complete the shootout/);
  for (const p of ["2", "3"]) { state = appendFootballEvent(state, kick("home", p)).state; state = appendFootballEvent(state, kick("away", p, false)).state; }
  assert.equal(shootoutStatus(state.events).winner, "home");
  assert.throws(() => appendFootballEvent(state, kick("home", "1")), /already decided/);
  const complete = finishFootballMatch(state, 20); assert.equal(complete.result.shootoutHome, 3); assert.equal(complete.result.home, 0);
  assert.equal(deriveFootballMetrics(complete).players.h1.goals, 0);
});

test("live participation metrics stop at observed match time", () => {
  const live = event(fixture(), { clientEventId: "clock", minute: 5 }).state;
  assert.equal(deriveFootballMetrics(live).players.h2.minutes, 5);
});
test("shootout sudden death waits until both teams have taken the same number of kicks", () => {
  const events = Array.from({ length: 10 }, (_, n) => ({ period: "shootout", type: "goal", team: n % 2 ? "away" : "home" }));
  assert.equal(shootoutStatus(events).complete, false);
  events.push({ period: "shootout", type: "goal", team: "home" }); assert.equal(shootoutStatus(events).complete, false);
  events.push({ period: "shootout", type: "shot", team: "away" }); assert.equal(shootoutStatus(events).winner, "home");
});
test("a side below the competition minimum cannot continue or finish normally", () => {
  const reduced = event(fixture(), { clientEventId: "reduce", type: "red_card", playerId: "h3" }).state;
  assert.throws(() => event(reduced, { clientEventId: "continue", type: "pass", playerId: "h2", minute: 6, outcome: "success" }), /minimum players/);
  assert.throws(() => finishFootballMatch(reduced, 20), /minimum players/);
});
