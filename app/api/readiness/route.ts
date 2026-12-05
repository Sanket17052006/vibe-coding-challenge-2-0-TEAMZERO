import { NextRequest, NextResponse } from "next/server";
import { canManageSport, requireRole } from "../../../lib/auth";
import { errorResponse } from "../../../lib/http";
import { readinessSnapshot } from "../../../lib/domain/readiness";
import { isScoutEligibleForSport } from "../../../lib/domain/scouting/eligibility";
import { getStore } from "../../../lib/store";
import { isSupportedSport } from "../../../lib/sports";

export async function GET(request: NextRequest) {
  try {
    const actor = await requireRole("coach", "player", "scout"); const query = request.nextUrl.searchParams;
    const sportRaw = query.get("sport"), requestedId = query.get("playerId");
    if (!isSupportedSport(sportRaw)) return NextResponse.json({ error: "Choose Cricket or Football." }, { status: 400 });
    if (actor.role === "player" && requestedId && requestedId !== actor.playerId) return NextResponse.json({ error: "Players may view only their own readiness records." }, { status: 403 });
    if (actor.role === "coach" && !canManageSport(actor, sportRaw)) return NextResponse.json({ error: "You are not assigned to this sport." }, { status: 403 });
    const store = await getStore(); const playerId = actor.role === "player" ? actor.playerId : requestedId;
    if (!playerId) return NextResponse.json({ error: "Select a player." }, { status: 400 });
    const player = store.players.find((row) => row.id === playerId && row.academyId === actor.academyId);
    if (!player) return NextResponse.json({ error: "Player not found." }, { status: 404 });
    const academySessions = store.sessions.filter((row) => row.academyId === actor.academyId);
    const academyMatches = store.matches.filter((row) => row.academyId === actor.academyId);
    if (actor.role === "scout" && !isScoutEligibleForSport(player, sportRaw, academySessions, academyMatches)) return NextResponse.json({ error: "Readiness records are available to Scouts only for Ready players." }, { status: 403 });
    const snapshot = readinessSnapshot({ player, sport: sportRaw, sessions: academySessions, matches: academyMatches, assessments: (store.developmentAssessments ?? []).filter((row) => row.academyId === actor.academyId && (actor.role !== "player" || row.visibility === "coach_player")), goals: (store.developmentGoals ?? []).filter((row) => row.academyId === actor.academyId) });
    return NextResponse.json(actor.role === "scout" ? { sport: sportRaw, scoutingSuitability: snapshot.scoutingSuitability } : snapshot, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}
