import test from "node:test";
import assert from "node:assert/strict";
import { createCricketRules } from "../lib/domain/cricket/rules.ts";
import { appendCricketDelivery, createCricketMatchState, deriveInningsScorecard, followOnVictory, replayCricketInnings, startCricketInnings } from "../lib/domain/cricket/scoring.ts";
import { cricketMatchScore } from "../lib/domain/cricket/match-score.ts";
import { runStatQuery } from "../lib/domain/scouting/stat-query.ts";
import { trialPool } from "../lib/domain/scouting/trial-squad.ts";
import { cricketPlayerMetrics } from "../lib/domain/cricket/metrics.ts";

function fixture(format = "custom", maxOvers = 2) {
  const rules = createCricketRules(format, { playersPerSide: 3, maxOversPerInnings: maxOvers, maxOversPerBowler: 1, freeHitOnNoBall: true });
  const participants = (prefix) => [1, 2, 3].map((n) => ({ id: `${prefix}${n}`, name: `${prefix}${n}` }));
  const cricket = createCricketMatchState({ format, playersPerSide: 3, rules, homeTeamName: "Home", awayTeamName: "Away", homeXI: participants("h"), awayXI: participants("a"), tossWinner: "home", tossDecision: "bat" });
  return startCricketInnings(cricket, { strikerId: "h1", nonStrikerId: "h2", bowlerId: "a1" });
}
function ball(state, id, event, bowlerId = "a1") { return appendCricketDelivery(state, { bowlerId, batRuns: 0, completedRuns: 0, wideRuns: 0, noBallRuns: 0, byeRuns: 0, legByeRuns: 0, penaltyRuns: 0, ...event }, id).state; }

test("career statistics distinguish did not bat from a zero-ball not-out innings", () => {
  const cricket = ball(fixture(), "opening-dot", {});
  const matches = [{id:"match",sport:"Cricket",status:"played",date:"2026-11-01",opponent:"Away",cricket}];
  const nonStriker = cricketPlayerMetrics(matches,{playerId:"h2"});
  assert.equal(nonStriker.batting.innings,1);
  assert.equal(nonStriker.batting.notOuts.value,1);
  assert.equal(nonStriker.recent[0].batting.balls,0);
  const didNotBat = cricketPlayerMetrics(matches,{playerId:"h3"});
  assert.equal(didNotBat.batting.innings,0);
  assert.equal(didNotBat.batting.notOuts.value,0);
  assert.equal(didNotBat.recent[0].batting,null);
});

test("a standard over counts only legal deliveries and stores balls as integers", () => {
  let state = fixture();
  state = ball(state, "wide-1", { wideRuns: 1 });
  state = ball(state, "nb-1", { noBallRuns: 1, batRuns: 2, completedRuns: 1 });
  for (let i = 0; i < 6; i++) state = ball(state, `legal-${i}`, { batRuns: i === 0 ? 4 : 0 });
  const score = deriveInningsScorecard(state, state.innings[0]);
  assert.equal(score.legalBalls, 6);
  assert.equal(score.overs, "1.0");
  assert.equal(score.extras.wide, 1);
  assert.equal(score.extras.noBall, 1);
  assert.equal(score.total, 8);
});

test("extras reconcile, strike rotates on completed runs, and no-ball free hit restrictions apply", () => {
  let state = fixture();
  state = ball(state, "nb", { noBallRuns: 1, batRuns: 1, completedRuns: 1 });
  assert.throws(() => ball(state, "illegal-caught", { dismissal: "caught", dismissedPlayerId: "h2", replacementBatterId: "h3" }), /free hit/);
  assert.throws(() => ball(state, "nb-caught", { noBallRuns: 1, dismissal: "caught", dismissedPlayerId: "h2", replacementBatterId: "h3" }), /No ball/);
  state = ball(state, "bye", { byeRuns: 2, completedRuns: 2 });
  const score = deriveInningsScorecard(state, state.innings[0]);
  assert.equal(score.total, 4);
  assert.equal(score.extras.byes, 2);
  assert.equal(score.bowlers.a1.conceded, 2);
});

test("invalid extras, impossible dismissals, duplicate event IDs and bad normalized maps are rejected", () => {
  const state = fixture();
  assert.throws(() => ball(state, "bad", { wideRuns: 1, noBallRuns: 1 }), /mutually inconsistent/);
  assert.throws(() => ball(state, "bad2", { dismissal: "caught", dismissedPlayerId: "h1" }), /incoming batter/);
  assert.throws(() => ball(state, "bad3", { pitch: { x: 2, y: 0.5 } }), /normalized/);
  assert.throws(() => ball(state, "bad4", { batRuns: 1.5 }), /run values/);
  const added = appendCricketDelivery(state, { bowlerId: "a1", batRuns: 0, completedRuns: 0, wideRuns: 0, noBallRuns: 0, byeRuns: 0, legByeRuns: 0, penaltyRuns: 0 }, "same-id");
  assert.equal(appendCricketDelivery(added.state, { bowlerId: "a1", batRuns: 6, completedRuns: 0, wideRuns: 0, noBallRuns: 0, byeRuns: 0, legByeRuns: 0, penaltyRuns: 0 }, "same-id").duplicate, true);
});

test("innings limits stop legal deliveries and bowling quotas reject extra overs", () => {
  let state = fixture("custom", 1);
  for (let i = 0; i < 6; i++) state = ball(state, `legal-${i}`, {});
  assert.equal(state.innings[0].completed, true);
  assert.throws(() => ball(state, "seventh", {}), /No active/);
});

test("scorecard correction replays source deliveries and recalculates totals", () => {
  let state = fixture();
  state = ball(state, "b1", { batRuns: 4 });
  state = ball(state, "b2", { wideRuns: 1 });
  const deliveries = state.innings[0].deliveries.map((entry) => entry.clientEventId === "b1" ? { ...entry, batRuns: 6 } : entry);
  state = replayCricketInnings(state, state.innings[0].id, deliveries);
  assert.equal(deriveInningsScorecard(state, state.innings[0]).total, 7);
});

test("format registry distinguishes T20, one-day and multi-day limits and rejects invalid settings", () => {
  assert.equal(createCricketRules("T20", { playersPerSide: 11 }).maxOversPerInnings, 20);
  assert.equal(createCricketRules("one_day", { playersPerSide: 11 }).maxOversPerBowler, 10);
  assert.equal(createCricketRules("multi_day", { playersPerSide: 11 }).inningsPerSide, 2);
  assert.equal(createCricketRules("multi_day", { playersPerSide: 11 }).freeHitOnNoBall, false);
  assert.throws(() => createCricketRules("T20", { playersPerSide: 12 }), /2 to 11/);
});

test("the final wicket needs no impossible incoming batter and dismissal must be on strike", () => {
  let state = fixture();
  state = ball(state, "wicket-1", { dismissal: "bowled", dismissedPlayerId: "h1", replacementBatterId: "h3" });
  assert.throws(() => ball(state, "wrong-batter", { dismissal: "bowled", dismissedPlayerId: "h1", replacementBatterId: "h2" }), /currently at the crease/);
  state = ball(state, "final-wicket", { dismissal: "bowled", dismissedPlayerId: "h2" });
  assert.equal(state.innings[0].completed, true);
  assert.equal(deriveInningsScorecard(state, state.innings[0]).wickets, 2);
});

test("multi-day follow-on requires the configured lead and can produce an innings victory", () => {
  const rules = createCricketRules("multi_day", { playersPerSide: 3, followOnMargin: 1, maxOversPerInnings: 1, maxOversPerBowler: 1 });
  const participants = (prefix) => [1, 2, 3].map((n) => ({ id: `${prefix}${n}`, name: `${prefix}${n}` }));
  let state = createCricketMatchState({ format: "multi_day", playersPerSide: 3, rules, homeTeamName: "Home", awayTeamName: "Away", homeXI: participants("h"), awayXI: participants("a"), tossWinner: "home", tossDecision: "bat" });
  state = startCricketInnings(state, { strikerId: "h1", nonStrikerId: "h2", bowlerId: "a1" });
  state = ball(state, "h-run", { batRuns: 2, completedRuns: 2 });
  for (let i = 0; i < 5; i++) state = ball(state, `h-ball-${i}`, {});
  state = startCricketInnings(state, { strikerId: "a1", nonStrikerId: "a2", bowlerId: "h1" });
  for (let i = 0; i < 6; i++) state = ball(state, `a-ball-${i}`, {}, "h1");
  assert.doesNotThrow(() => startCricketInnings(state, { strikerId: "h1", nonStrikerId: "h2", bowlerId: "a1", followOn: false }));
  state = startCricketInnings(state, { strikerId: "a1", nonStrikerId: "a2", bowlerId: "h1", followOn: true });
  state = ball(state, "a2-runs", { batRuns: 3, completedRuns: 3 }, "h1");
  for (let i = 0; i < 5; i++) state = ball(state, `a2-ball-${i}`, {}, "h1");
  assert.equal(followOnVictory(state, state.innings), true);
  assert.equal(state.innings.length, 3);
});

test("fielding dismissals require a valid fielder and timed out cannot be scored as a ball event", () => {
  const state = fixture();
  assert.throws(() => ball(state, "caught-no-fielder", { dismissal: "caught", dismissedPlayerId: "h1", replacementBatterId: "h3" }), /credited fielder/);
  assert.throws(() => ball(state, "stumping-non-keeper", { dismissal: "stumped", dismissedPlayerId: "h1", replacementBatterId: "h3", fielderId: "a2" }), /designated wicketkeeper/);
  state.awayXI[1].keeper = true;
  const caught = ball(state, "caught-by-keeper", { dismissal: "caught", dismissedPlayerId: "h1", replacementBatterId: "h3", fielderId: "a2" });
  assert.equal(deriveInningsScorecard(caught, caught.innings[0]).fielders.a2.catches, 1);
  assert.equal(deriveInningsScorecard(caught, caught.innings[0]).wicketkeepers.a2.catches, 1);
  assert.throws(() => ball(state, "timed-out", { dismissal: "timed_out", dismissedPlayerId: "h1", replacementBatterId: "h3" }), /non-delivery innings event/);
  assert.throws(() => ball(state, "retired-hurt", { dismissal: "retired_hurt", dismissedPlayerId: "h1", replacementBatterId: "h3" }), /non-delivery innings event/);
});

test("career metrics derive from recorded ball events and mark zero-denominator averages unavailable", () => {
  let state = fixture();
  state = ball(state, "four", { batRuns: 4 });
  const match = { id: "match-1", academyId: "academy-1", date: "2026-11-01", sport: "Cricket", opponent: "Away", status: "scheduled", scores: [], createdAt: "2026-11-01", cricket: { ...state, seasonId: "season-1" } };
  const metrics = cricketPlayerMetrics([match], { playerId: "h1", format: "custom", seasonId: "season-1" });
  assert.equal(metrics.batting.runs.value, 4);
  assert.equal(metrics.batting.strikeRate.value, 400);
  assert.equal(metrics.batting.average.value, null);
  assert.equal(metrics.batting.average.availability, "insufficient-data");
  assert.equal(metrics.recent[0].opponent, "Away");
  assert.equal(cricketPlayerMetrics([match], { playerId: "h1", seasonId: "missing" }).batting.innings, 0);
});

test("coach-entered Cricket score sheets stay visible without inventing ball-by-ball metrics", () => {
  const legacyMatch = { id: "legacy-cricket", academyId: "academy-1", date: "2026-12-04", sport: "Cricket", opponent: "Sun City", status: "played", scores: [{ playerId: "h1", value: 167, rating: 10, stats: { runs: 167, wickets: 10, catches: 1 } }], result: { academyScore: "167/8", opponentScore: "162/10", outcome: "win" }, createdAt: "2026-12-04" };
  const metrics = cricketPlayerMetrics([legacyMatch], { playerId: "h1" });
  assert.deepEqual(metrics.legacy, [{ matchId: "legacy-cricket", date: "2026-12-04", opponent: "Sun City", score: 167, rating: 10, stats: { runs: 167, wickets: 10, catches: 1 } }]);
  assert.equal(metrics.recent.length, 0);
  assert.equal(metrics.batting.runs.value, 0);
  assert.equal(metrics.batting.strikeRate.value, null);
  assert.equal(cricketPlayerMetrics([legacyMatch], { playerId: "h1", format: "T20" }).legacy.length, 0, "unknown legacy formats are not falsely included in a selected format");
  assert.equal(cricketPlayerMetrics([legacyMatch], { playerId: "h1", seasonId: "season-1" }).legacy.length, 0, "unknown legacy seasons are not falsely included in a selected season");
});

test("mixed Cricket score rows, detail events and duplicate representations count each match once", () => {
  const cricket = { ...ball(fixture(), "four", { batRuns: 4 }), phase: "completed" };
  const common = { academyId: "academy", sport: "Cricket", status: "played", opponent: "Away" };
  const detailed = { ...common, id: "combined", date: "2025-01-02", cricket, scores: [{ playerId: "h1", value: 99 }] };
  const summary = { ...common, id: "combined", date: "2025-01-02", scores: [{ playerId: "h1", value: 88 }, { playerId: "h3", value: 7 }] };
  const legacy = { ...common, id: "legacy", date: "2025-01-01", scores: [{ playerId: "h1", value: 10 }, { playerId: "h3", value: 0 }] };
  const data = [detailed, summary, legacy, legacy];
  assert.equal(cricketMatchScore(detailed, "h2"), 0);
  assert.equal(cricketMatchScore(detailed, "h3"), null);
  const career = cricketPlayerMetrics(data, { playerId: "h1" });
  assert.equal(career.matchScore.average, 7);
  assert.equal(career.matchScore.scoredMatches, 2);
  assert.equal(career.batting.runs.value, 4);
  assert.equal(career.batting.average.value, null);
  assert.equal(cricketPlayerMetrics(data, { playerId: "h3" }).matchScore.average, 3.5);
  const players = ["h1", "h3"].map(id => ({ id, name: id, active: true, sport: "Cricket", academyId: "academy" }));
  const sessions = [{ academyId: "academy", sport: "Cricket", status: "closed", playerIds: ["h1","h3"], attendance: players.map(player => ({ playerId: player.id, status: "Present" })) }];
  const ranked = trialPool({ players, sessions, matches: data }, { sport: "Cricket", academyId: "academy" });
  assert.deepEqual(ranked.map(row => [row.player.id,row.score.average,row.score.scoredMatches,row.ready]), [["h1",7,2,true],["h3",3.5,2,true]]);
  const query = runStatQuery({ query: "Ready Cricket players ranked by average match score", players, sessions, matches: data, sports: ["Cricket"] });
  assert.deepEqual(query.rows.map(row => row.value), [7, 3.5]);
  assert.equal(detailed.scores[0].value, 99);
});