import { NextRequest, NextResponse } from "next/server";
import { canManageSport, requireRole } from "../../../../lib/auth";
import { errorResponse, readJsonBody } from "../../../../lib/http";
import { footballPlayerMetrics } from "../../../../lib/domain/football/metrics";
import { rankFootballScoutCandidates, type FootballScoutCandidate } from "../../../../lib/domain/scouting/football-assistant";

import { getStore } from "../../../../lib/store";
import { rateLimit } from "../../../../lib/rate-limit";
import { isScoutEligibleForSport } from "../../../../lib/domain/scouting/eligibility";

export async function POST(request: NextRequest) {
  try {
    const actor = await requireRole("coach", "scout");
    if (actor.role === "coach" && !canManageSport(actor, "Football")) return NextResponse.json({ error: "You are not assigned to Football." }, { status: 403 });
    const limited = await rateLimit(request, "scouting-assistant", actor.id, 30, 60_000);
    if (limited) return limited;
    const body = await readJsonBody(request);
    if (!body || typeof body.query !== "string" || body.query.length > 200) return NextResponse.json({ error: "Enter a role or recorded Football metric (up to 200 characters)." }, { status: 400 });
    const store = await getStore();
    const academySessions = store.sessions.filter((session) => session.academyId === actor.academyId);
    const academyMatches = store.matches.filter((match) => match.academyId === actor.academyId);
    const players = store.players.filter((player) => player.academyId === actor.academyId && player.active && (player.sports ?? [player.sport]).includes("Football") && (actor.role === "coach" || isScoutEligibleForSport(player, "Football", academySessions, academyMatches)));
    const candidates: FootballScoutCandidate[] = players.map((player) => {
      const metrics = footballPlayerMetrics(academyMatches, { playerId: player.id });
      const defending = metrics.defending;
      const passing = metrics.passing;
      const position = store.footballProfiles?.find((profile) => profile.academyId === actor.academyId && profile.playerId === player.id)?.primaryPosition ?? player.position ?? null;
      return {
        playerId: player.id,
        name: player.name,
        position,
        appearances: metrics.appearances,
        minutes: metrics.minutes.value,
        recoveries: defending.recoveries,
        duels: defending.duels,
        duelsWon: defending.duelsWon,
        interceptions: defending.interceptions,
        tackles: defending.tacklesAttempted,
        tacklesWon: defending.tacklesWon,
        passes: passing.attempts,
        completedPasses: passing.completed,
        saves: metrics.goalkeeping.saves,
      };
    });
    const result = rankFootballScoutCandidates(candidates, body.query.trim());
    return NextResponse.json({ ...result, source: "completed Football event records", method: "peer-relative descriptive ranking", playerCount: players.length }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}
