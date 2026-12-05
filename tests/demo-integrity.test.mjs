import test from "node:test";
import assert from "node:assert/strict";
import { cloneDemoStore } from "../lib/demo-data.ts";
import { assertSingleAcademyState } from "../lib/domain/accounts.ts";
import { deriveInningsScorecard } from "../lib/domain/cricket/scoring.ts";
import { deriveFootballMetrics } from "../lib/domain/football/engine.ts";
test("fictional demo data is reproducible and all event-derived scorecards reconcile", () => {
  const state = cloneDemoStore();
  const today=new Date().toISOString().slice(0,10);
  for(const record of [...state.matches.filter(row=>row.status==="played"),...state.sessions.filter(row=>row.status==="closed")]) assert.ok(record.date<=today,record.id+" is future dated");
  assert.deepEqual(state, cloneDemoStore());
  assertSingleAcademyState(state);
  assert.equal(state.players.length, 60);
  assert.equal(new Set(state.players.map((player) => player.name)).size, 60);
  assert.equal(state.seasons.length, 4);
  assert.equal(state.matches.length, 392);
  assert.equal(state.sessions.length, 320);
  for (const sport of ["Cricket", "Football"]) {
    assert.ok(state.players.filter((p) => p.sports.includes(sport)).length >= 30);
    assert.ok(state.matches.some((m) => m.sport === sport && m.status === "scheduled"));
    assert.ok(state.matches.some((m) => m.sport === sport && (m.cricket?.phase === "in_progress" || m.football?.phase === "live")));
  }
  for (const match of state.matches) {
    if (match.cricket) for (const innings of match.cricket.innings) {
      const score = deriveInningsScorecard(match.cricket, innings);
      assert.equal(score.total, Object.values(score.batters).reduce((n, b) => n + b.runs, 0) + Object.values(score.extras).reduce((n, v) => n + v, 0));
      assert.equal(score.legalBalls, Object.values(score.bowlers).reduce((n, b) => n + b.legalBalls, 0));
      assert.ok(score.legalBalls <= 60);
    }
    if (match.football) {
      const metrics = deriveFootballMetrics(match.football);
      for (const row of Object.values(metrics.players)) { assert.ok(row.passAccuracy === null || row.passAccuracy <= 100); assert.ok(row.minutes <= 90); }
      if (match.result) assert.equal(Number(match.result.academyScore), metrics.score.home);
    }
  }
});
