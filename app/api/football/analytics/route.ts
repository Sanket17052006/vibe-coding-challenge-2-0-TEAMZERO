import { NextRequest, NextResponse } from "next/server";
import { canManageSport, requireRole } from "../../../../lib/auth";
import { errorResponse } from "../../../../lib/http";
import { footballPlayerMetrics } from "../../../../lib/domain/football/metrics";
import { isScoutEligibleForSport } from "../../../../lib/domain/scouting/eligibility";
import { getStore } from "../../../../lib/store";
import { FOOTBALL_FORMATS, isISODate } from "../../../../lib/sports";

export async function GET(request: NextRequest) {
  try {
    const actor = await requireRole("coach", "player", "scout");
    if (actor.role === "coach" && !canManageSport(actor, "Football")) return NextResponse.json({ error: "You are not assigned to Football." }, { status: 403 });
    const query = request.nextUrl.searchParams; const playerId = actor.role === "player" ? actor.playerId : query.get("playerId");
    if (!playerId) return NextResponse.json({ error: "Select a Football player." }, { status: 400 });
    const from = query.get("from") ?? undefined, to = query.get("to") ?? undefined, format = query.get("format") ?? undefined, seasonId = query.get("seasonId") ?? undefined;
    if (from && !isISODate(from) || to && !isISODate(to)) return NextResponse.json({ error: "Dates must use valid YYYY-MM-DD values." }, { status: 400 });
    if (from && to && from > to) return NextResponse.json({ error: "Start date must be on or before end date." }, { status: 400 });
    if (format && !FOOTBALL_FORMATS.includes(format as never)) return NextResponse.json({ error: "Choose a supported Football format." }, { status: 400 });
    const store = await getStore(); const player = store.players.find((row) => row.id === playerId && row.academyId === actor.academyId && (row.sports ?? [row.sport]).includes("Football"));
    if (!player || actor.role === "player" && actor.playerId !== player.id) return NextResponse.json({ error: "Football player not found." }, { status: 404 });
    const matches = store.matches.filter((row) => row.academyId === actor.academyId && row.sport === "Football");
    if (seasonId && !store.seasons?.some((row) => row.id === seasonId && row.academyId === actor.academyId)) return NextResponse.json({ error: "Season not found in this academy." }, { status: 400 });
    if (actor.role === "scout" && !isScoutEligibleForSport(player, "Football", store.sessions.filter((row) => row.academyId === actor.academyId), matches)) return NextResponse.json({ error: "Football analytics are available to Scouts only for Ready players." }, { status: 403 });
    const metrics = footballPlayerMetrics(matches, { playerId, format, seasonId, from, to });
    const profile = store.footballProfiles?.find((row) => row.playerId === player.id && row.academyId === actor.academyId);
    return NextResponse.json({ metrics, position: profile?.primaryPosition ?? null, positionAvailability: profile ? "available" : "unknown" }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}
