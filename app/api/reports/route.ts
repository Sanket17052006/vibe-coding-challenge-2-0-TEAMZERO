import { NextRequest, NextResponse } from "next/server";
import { canManageSport, requireRole } from "../../../lib/auth";
import { errorResponse } from "../../../lib/http";
import { isScoutEligibleForSport } from "../../../lib/domain/scouting/eligibility";
import { getStore } from "../../../lib/store";
import { cricketPlayerMetrics } from "../../../lib/domain/cricket/metrics";
import { deriveInningsScorecard } from "../../../lib/domain/cricket/scoring";
import { deriveFootballMetrics } from "../../../lib/domain/football/engine";
import { csvDocument } from "../../../lib/domain/reports/csv";
import { isSupportedSport } from "../../../lib/sports";

const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
export async function GET(request: NextRequest) {
  try {
    const actor = await requireRole("coach", "player", "scout"); const query = request.nextUrl.searchParams;
    const kind = query.get("kind") ?? "player-performance", playerId = query.get("playerId"), matchId = query.get("matchId"), sportRaw = query.get("sport");
    if (!['player-performance', 'cricket-scorecard', 'football-match', 'development', 'attendance', 'academy-summary'].includes(kind)) return fail("Choose a supported report type.");
    const store = await getStore(); const academyPlayers = store.players.filter((row) => row.academyId === actor.academyId);
    const targetId = actor.role === "player" ? actor.playerId : playerId;
    const target = targetId ? academyPlayers.find((row) => row.id === targetId) : undefined;
    if (targetId && !target) return fail("Player not found in your academy.", 404);
    if (actor.role === "player" && (!target || target.id !== actor.playerId)) return fail("Players may export only their own records.", 403);
    if (actor.role === "scout" && (!target || !sportRaw || !isSupportedSport(sportRaw) || !isScoutEligibleForSport(target, sportRaw, store.sessions.filter((row) => row.academyId === actor.academyId), store.matches.filter((row) => row.academyId === actor.academyId)))) return fail("Scouts may export reports only for Ready players in that sport.", 403);
    if(kind==="development"&&(actor.role==="scout"||actor.role==="player"&&target&&target.age<18)) return fail("Development exports require an authorised Coach or the adult player.",403);
    const allowSport = (sport: string) => actor.role === "scout" ? sport === sportRaw : actor.role !== "coach" || canManageSport(actor, sport);
    let rows: unknown[][];
    if (kind === "attendance") {
      if (actor.role === "scout") return fail("Attendance exports are limited to academy Coaches and the player's own record.", 403);
      rows = [["date", "sport", "session_id", "training_focus", "player_id", "attendance"]];
      for (const session of store.sessions.filter((row) => row.academyId === actor.academyId && row.status === "closed" && allowSport(row.sport))) for (const attendance of session.attendance) if (!target || attendance.playerId === target.id) rows.push([session.date, session.sport, session.id, session.training?.focus, attendance.playerId, attendance.status]);
    } else if (kind === "academy-summary") {
      if (actor.role !== "coach") return fail("Academy reports are available to Coaches only.", 403);
      rows = [["player", "player_id", "sport", "closed_sessions", "present_sessions", "attendance_percent", "completed_matches"]];
      for (const player of academyPlayers.filter((row) => row.active)) for (const sport of player.sports ?? [player.sport]) if (allowSport(sport)) {
        const sessions = store.sessions.filter((row) => row.academyId === actor.academyId && row.sport === sport && row.status === "closed" && (row.playerIds ?? row.attendance.map((entry) => entry.playerId)).includes(player.id));
        const present = sessions.filter((row) => row.attendance.some((entry) => entry.playerId === player.id && entry.status === "Present")).length;
        const completedMatches = store.matches.filter((row) => row.academyId === actor.academyId && row.status === "played" && row.sport === sport && (row.football?.participation.some((entry) => entry.playerId === player.id) || row.cricket && [...row.cricket.homeXI, ...row.cricket.awayXI].some((entry) => entry.id === player.id || entry.academyPlayerId === player.id) || row.scores.some((entry) => entry.playerId === player.id))).length;
        rows.push([player.name, player.id, sport, sessions.length, present, sessions.length ? (present / sessions.length * 100).toFixed(1) : "", completedMatches]);
      }
    } else if (kind === "football-match" || kind === "cricket-scorecard") {
      const match = store.matches.find((row) => row.id === matchId && row.academyId === actor.academyId && row.sport === (kind === "football-match" ? "Football" : "Cricket"));
      if (!match || !allowSport(match.sport)) return fail("Match not found or you are not assigned to this sport.", 404);
      if (actor.role === "scout" || actor.role === "player" && !target) return fail("This match report is not available for this role.", 403);
      if (kind === "cricket-scorecard") {
        if (!match.cricket) return fail("This match does not have an event scorecard.", 409);
        rows = [["innings", "batting_side", "player_id", "runs", "balls", "fours", "sixes", "dismissal", "bowled_overs", "runs_conceded", "wickets", "catches", "run_outs", "stumpings"]];
        for (const innings of match.cricket.innings) { const card = deriveInningsScorecard(match.cricket!, innings); for (const [id, batter] of Object.entries(card.batters)) if (!target || id === target.id) rows.push([innings.id, innings.battingSide, id, batter.runs, batter.balls, batter.fours, batter.sixes, batter.out ? batter.dismissal ?? "out" : "not out", "", "", "", "", "", ""]); for (const [id, bowler] of Object.entries(card.bowlers)) if (!target || id === target.id) rows.push([innings.id, innings.bowlingSide, id, "", "", "", "", "", bowler.overs, bowler.conceded, bowler.wickets, card.fielders[id]?.catches ?? 0, card.fielders[id]?.runOuts ?? 0, card.wicketkeepers[id]?.stumpings ?? 0]); }
      } else {
        if (!match.football) return fail("This match does not have an event match centre.", 409);
        const football = match.football, metrics = deriveFootballMetrics(football);
        rows = [["match", "phase", "player_id", "minutes", "goals", "assists", "shots", "shots_on_target", "passes", "completed_passes", "tackles", "tackles_won", "saves", "yellow_cards", "red_cards"]];
        for (const [id, stats] of Object.entries(metrics.players)) if (!target || id === target.id) rows.push([match.id, football.phase, id, stats.minutes, stats.goals, stats.assists, stats.shots, stats.shotsOnTarget, stats.passes, stats.completedPasses, stats.tacklesAttempted, stats.tacklesWon, stats.saves, stats.yellowCards, stats.redCards]);
      }
    } else if (kind === "development") {
      if (!target) return fail("Select a player for a development report.");
      rows = [["player", "sport", "role", "category", "metric", "value", "unit", "observed_at", "sample_size", "notes"]];
      for (const row of store.developmentAssessments ?? []) if (row.academyId === actor.academyId && row.playerId === target.id && allowSport(row.sport) && (actor.role !== "player" || row.visibility === "coach_player")) rows.push([target.name, row.sport, row.role, row.category, row.metric, row.value, row.unit, row.observedAt, row.sampleSize, row.notes]);
      rows.push(["Goals", "", "", "", "", "", "", "", "", ""]);
      for (const goal of store.developmentGoals ?? []) if (goal.academyId === actor.academyId && goal.playerId === target.id && allowSport(goal.sport)) rows.push([target.name, goal.sport, "goal", goal.status, goal.title, goal.description, "", goal.dueDate, "", ""]);
      rows.push(["Training Workload", "", "", "", "", "", "", "", "", ""]);
      for (const workload of store.trainingWorkloads ?? []) { const session = store.sessions.find((row) => row.id === workload.sessionId && row.academyId === actor.academyId); if (workload.academyId === actor.academyId && workload.playerId === target.id && session && allowSport(workload.sport)) rows.push([target.name, workload.sport, "training workload", "recorded", session.training?.focus ?? "", workload.durationMinutes, "minutes", session.date, workload.perceivedExertion, workload.notes]); }
    } else {
      if (!target) return fail("Select a player for a performance report.");
      if (!sportRaw || !isSupportedSport(sportRaw) || !(target.sports ?? [target.sport]).includes(sportRaw) || !allowSport(sportRaw)) return fail("Choose a sport registered for the player.");
      rows = [["player", "sport", "match_id", "date", "opponent", "source", "metric", "value", "unit"]];
      for (const match of store.matches.filter((row) => row.academyId === actor.academyId && row.sport === sportRaw && row.status === "played")) {
        if (sportRaw === "Cricket" && match.cricket) {
          const metrics = cricketPlayerMetrics([match], { playerId: target.id });
          for (const section of [metrics.batting, metrics.bowling, metrics.fielding, metrics.wicketkeeping]) for (const [key, metric] of Object.entries(section)) if (metric && typeof metric === "object" && "value" in metric) rows.push([target.name, sportRaw, match.id, match.date, match.opponent, "cricket-metrics-v1", key, metric.value, metric.unit]);
        } else if (sportRaw === "Football" && match.football) {
          const metrics = deriveFootballMetrics(match.football).players[target.id];
          if (metrics) for (const [key, value] of Object.entries(metrics)) if (typeof value === "number" || value === null) rows.push([target.name, sportRaw, match.id, match.date, match.opponent, "football-event-metrics-v1", key, value, key.includes("Per90") ? "per-90-minutes" : "count-or-percent"]);
        } else {
          const legacy = match.scores.find((row) => row.playerId === target.id);
          if (legacy) rows.push([target.name, sportRaw, match.id, match.date, match.opponent, "coach-entered-legacy", "score", legacy.value, "legacy-unspecified"]);
        }
      }
    }
    const filename = `khelgrid-${kind}-${new Date().toISOString().slice(0, 10)}.csv`;
    return new NextResponse(`\uFEFF${csvDocument(rows)}`, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) { return errorResponse(error); }
}
