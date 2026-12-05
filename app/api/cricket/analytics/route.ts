import { NextRequest, NextResponse } from "next/server";
import { canManageSport, requireRole } from "../../../../lib/auth";
import { errorResponse } from "../../../../lib/http";
import { cricketPlayerMetrics } from "../../../../lib/domain/cricket/metrics";
import { getStore } from "../../../../lib/store";
import { isScoutEligibleForSport } from "../../../../lib/domain/scouting/eligibility";

export async function GET(request: NextRequest) {
  try {
    const actor = await requireRole("coach", "player", "scout");
    if (actor.role === "coach" && !canManageSport(actor, "Cricket")) return NextResponse.json({ error: "You are not assigned to Cricket." }, { status: 403 });
    const query = request.nextUrl.searchParams; const playerId = actor.role === "player" ? actor.playerId : query.get("playerId");
    if (!playerId) return NextResponse.json({ error: "Select a player." }, { status: 400 });
    if (["from", "to"].some((key) => { const value = query.get(key); return value !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`)) || new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value); })) return NextResponse.json({ error: "Dates must be valid calendar dates in YYYY-MM-DD format." }, { status: 400 });
    if (query.get("from") && query.get("to") && query.get("from")! > query.get("to")!) return NextResponse.json({ error: "The start date must be on or before the end date." }, { status: 400 });
    if ((query.get("seasonId")?.length ?? 0) > 120) return NextResponse.json({ error: "Season filter is too long." }, { status: 400 });
    if (query.get("format") && !["T10", "T20", "one_day", "multi_day", "custom"].includes(query.get("format")!)) return NextResponse.json({ error: "Unsupported Cricket format filter." }, { status: 400 });
    const store = await getStore(); const player = store.players.find((entry) => entry.academyId === actor.academyId && entry.id === playerId && (entry.sports ?? [entry.sport]).includes("Cricket"));
    if (!player || actor.role === "player" && actor.playerId !== player.id) return NextResponse.json({ error: "Cricket player not found." }, { status: 404 });
    const matches = store.matches.filter((match) => match.academyId === actor.academyId);
    if (actor.role === "scout" && !isScoutEligibleForSport(player, "Cricket", store.sessions.filter((row) => row.academyId === actor.academyId), matches)) return NextResponse.json({ error: "Cricket analytics are available to Scouts only for Ready players." }, { status: 403 });
    const metrics = cricketPlayerMetrics(matches, { playerId, format: query.get("format") ?? undefined, seasonId: query.get("seasonId") ?? undefined, from: query.get("from") ?? undefined, to: query.get("to") ?? undefined });
    const seasonIds = new Set(matches.filter((match) => match.cricket && [...match.cricket.homeXI, ...match.cricket.awayXI].some((entry) => entry.id === playerId)).map((match) => match.cricket?.seasonId).filter(Boolean));
    const seasons = (store.seasons ?? []).filter((season) => season.academyId === actor.academyId && seasonIds.has(season.id)).map(({ id, name }) => ({ id, name }));
    return NextResponse.json({ metrics, seasons }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}
