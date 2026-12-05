import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { canManageSport, currentUser, requireRole } from "../../../../../../lib/auth";
import { errorResponse, readJsonBody } from "../../../../../../lib/http";
import { mutateStore, getStore, recordAudit } from "../../../../../../lib/store";
import { isSupportedSport } from "../../../../../../lib/sports";
import { validateCricketProfile, validateFootballProfile } from "../../../../../../lib/validation/sport-profiles";
import { isScoutEligibleForSport } from "../../../../../../lib/domain/scouting/eligibility";

type Context = { params: Promise<{ id: string; sport: string }> };
export async function GET(_request: NextRequest, { params }: Context) {
  try {
    const actor = await currentUser(); if (!actor) return NextResponse.json({ error: "Please log in to continue." }, { status: 401 });
    const { id, sport: rawSport } = await params; const sport = rawSport === "cricket" ? "Cricket" : rawSport === "football" ? "Football" : "";
    if (!isSupportedSport(sport)) return NextResponse.json({ error: "Choose Cricket or Football." }, { status: 400 });
    if (actor.role === "player" && actor.playerId !== id) return NextResponse.json({ error: "You can only view your own sport profile." }, { status: 403 });
    if (actor.role === "coach" && !canManageSport(actor, sport)) return NextResponse.json({ error: "You are not assigned to this sport." }, { status: 403 });
    const state = await getStore(); const player = state.players.find((entry) => entry.academyId === actor.academyId && entry.id === id && entry.active && entry.sports?.includes(sport));
    if (!player) return NextResponse.json({ error: "Active player sport membership not found." }, { status: 404 });
    if (actor.role === "scout" && !isScoutEligibleForSport(player, sport, state.sessions.filter((entry)=>entry.academyId===actor.academyId), state.matches.filter((entry)=>entry.academyId===actor.academyId))) return NextResponse.json({ error: "This player is not eligible for scout profile access in that sport." }, { status: 403 });
    const profile = sport === "Cricket" ? state.cricketProfiles?.find((entry) => entry.academyId === actor.academyId && entry.playerId === id) : state.footballProfiles?.find((entry) => entry.academyId === actor.academyId && entry.playerId === id);
    return NextResponse.json({ profile: profile ?? null }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}

export async function PUT(request: NextRequest, { params }: Context) {
  try {
    const actor = await requireRole("coach"); const { id, sport: rawSport } = await params;
    const sport = rawSport === "cricket" ? "Cricket" : rawSport === "football" ? "Football" : "";
    if (!isSupportedSport(sport)) return NextResponse.json({ error: "Choose Cricket or Football." }, { status: 400 });
    if (!canManageSport(actor, sport)) return NextResponse.json({ error: "You are not assigned to this sport." }, { status: 403 });
    const body = await readJsonBody(request); if (!body) return NextResponse.json({ error: "Send a profile as a same-origin JSON object." }, { status: 400 });
    const result = await mutateStore((state) => {
      const player = state.players.find((entry) => entry.academyId === actor.academyId && entry.id === id && entry.active && entry.sports?.includes(sport));
      const academy = state.academies.find((entry) => entry.id === actor.academyId);
      if (!player || !academy?.sports?.includes(sport)) return { error: "Player and academy must both have active membership in this sport.", status: 409 as const };
      const existing = sport === "Cricket" ? state.cricketProfiles!.find((entry) => entry.academyId === actor.academyId && entry.playerId === id) : state.footballProfiles!.find((entry) => entry.academyId === actor.academyId && entry.playerId === id);
      const context = { id: existing?.id ?? randomUUID(), academyId: actor.academyId, playerId: id, createdAt: existing?.createdAt, updatedAt: new Date().toISOString() };
      const validated = sport === "Cricket" ? validateCricketProfile(body, context) : validateFootballProfile(body, context);
      if (!validated.ok) return { error: validated.error, status: 400 as const };
      const profiles = sport === "Cricket" ? state.cricketProfiles! : state.footballProfiles!;
      const index = profiles.findIndex((entry) => entry.academyId === actor.academyId && entry.playerId === id);
      if (index < 0) profiles.push(validated.value as never); else profiles[index] = validated.value as never;
      recordAudit(state, actor.id, `${sport.toLowerCase()}.profile.saved`, id, { role: sport === "Cricket" ? (validated.value as { primaryRole: string }).primaryRole : (validated.value as { primaryPosition: string }).primaryPosition });
      return { profile: validated.value, created: index < 0 };
    });
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ profile: result.profile }, { status: result.created ? 201 : 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return errorResponse(error); }
}
