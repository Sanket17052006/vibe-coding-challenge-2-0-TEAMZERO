import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { canManageSport, requireRole } from "../../../lib/auth";
import { errorResponse, readJsonBody } from "../../../lib/http";
import { mutateStore, getStore, recordAudit } from "../../../lib/store";
import { isSupportedSport } from "../../../lib/sports";
import type { Sport } from "../../../lib/sports";
import type { Team } from "../../../lib/types";

export async function GET() {
  try {
    const actor = await requireRole("coach"); const state = await getStore();
    const teams = (state.teams ?? []).filter((team) => team.academyId === actor.academyId && (actor.isOwner || canManageSport(actor, team.sport)));
    const seasons = (state.seasons ?? []).filter((season) => season.academyId === actor.academyId);
    return NextResponse.json({ teams, seasons }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireRole("coach"); const body = await readJsonBody(request);
    if (!body) return NextResponse.json({ error: "Send team details as a JSON object." }, { status: 400 });
    const sport = body.sport; const name = typeof body.name === "string" ? body.name.trim() : ""; const ageCategory = typeof body.ageCategory === "string" ? body.ageCategory.trim() : "";
    if (!isSupportedSport(sport) || !name || name.length > 80 || !ageCategory || ageCategory.length > 40) return NextResponse.json({ error: "Choose Cricket or Football and provide a team name and age category." }, { status: 400 });
    if (!canManageSport(actor, sport)) return NextResponse.json({ error: "You are not assigned to this sport." }, { status: 403 });
    const result = await mutateStore((state) => {
      const academy = state.academies.find((entry) => entry.id === actor.academyId);
      if (!academy?.sports?.includes(sport)) return { error: "Your academy must offer this sport before creating its team.", status: 409 as const };
      if (body.seasonId !== undefined && body.seasonId !== null && typeof body.seasonId !== "string") return { error: "Choose a valid season.", status: 400 as const };
      const seasonId = typeof body.seasonId === "string" && body.seasonId ? body.seasonId : undefined;
      if (seasonId && !state.seasons?.some((season) => season.id === seasonId && season.academyId === actor.academyId && season.status === "active")) return { error: "Choose an active season in this academy.", status: 400 as const };
      if (state.teams?.some((team) => team.academyId === actor.academyId && team.sport === sport && team.name.toLowerCase() === name.toLowerCase() && team.active)) return { error: "An active team with this name already exists in this sport.", status: 409 as const };
      const now = new Date().toISOString();
      const team: Team = { id: randomUUID(), academyId: actor.academyId, sport: sport as Sport, name, ageCategory, seasonId, coachIds: [actor.id], active: true, createdAt: now, updatedAt: now };
      state.teams!.push(team); recordAudit(state, actor.id, "team.created", team.id, { sport, name, ageCategory }); return { team };
    });
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json(result, { status: 201 });
  } catch (error) { return errorResponse(error); }
}

export async function PATCH(request: NextRequest) {
  try {
    const actor = await requireRole("coach"); const body = await readJsonBody(request);
    if (!body || typeof body.teamId !== "string") return NextResponse.json({ error: "Choose a team and provide valid updates." }, { status: 400 });
    const result = await mutateStore((state) => {
      const team = state.teams?.find((entry) => entry.id === body.teamId && entry.academyId === actor.academyId);
      if (!team) return { error: "Team not found.", status: 404 as const };
      if (!canManageSport(actor, team.sport)) return { error: "You are not assigned to this team's sport.", status: 403 as const };
      if (body.name !== undefined) { if (typeof body.name !== "string") return { error: "Team name must be text.", status: 400 as const }; const name = body.name.trim(); if (!name || name.length > 80) return { error: "Team name must be 1–80 characters.", status: 400 as const }; if (state.teams?.some((entry)=>entry.id!==team.id&&entry.academyId===team.academyId&&entry.sport===team.sport&&entry.active&&entry.name.toLowerCase()===name.toLowerCase())) return { error: "An active team with this name already exists in this sport.", status: 409 as const }; team.name = name; }
      if (body.ageCategory !== undefined) { if (typeof body.ageCategory !== "string") return { error: "Age category must be text.", status: 400 as const }; const age = body.ageCategory.trim(); if (!age || age.length > 40) return { error: "Age category must be 1–40 characters.", status: 400 as const }; team.ageCategory = age; }
      if (body.seasonId !== undefined) { if (body.seasonId !== null && (typeof body.seasonId !== "string" || !state.seasons?.some((season) => season.id === body.seasonId && season.academyId === actor.academyId && season.status === "active"))) return { error: "Choose an active season in this academy.", status: 400 as const }; team.seasonId = body.seasonId || undefined; }
      if (body.captainId !== undefined || body.viceCaptainId !== undefined) {
        const captainId = body.captainId === undefined ? team.captainId : body.captainId || undefined;
        const viceCaptainId = body.viceCaptainId === undefined ? team.viceCaptainId : body.viceCaptainId || undefined;
        const activeMember = (id: unknown) => id === undefined || state.teamMemberships?.some((m) => m.teamId === team.id && m.academyId === actor.academyId && m.playerId === id && !m.leftAt);
        if (captainId && captainId === viceCaptainId || !activeMember(captainId) || !activeMember(viceCaptainId)) return { error: "Captains must be distinct active members of this team.", status: 400 as const };
        team.captainId = captainId as string | undefined; team.viceCaptainId = viceCaptainId as string | undefined;
      }
      if (body.coachIds !== undefined) {
        if (!Array.isArray(body.coachIds) || body.coachIds.some((id) => typeof id !== "string" || !state.users.some((user) => user.id === id && user.academyId === actor.academyId && user.role === "coach" && user.status === "active" && (user.isOwner || !user.coachSports || user.coachSports.includes(team.sport))))) return { error: "Assign only active Coaches in this academy who are permitted for the sport.", status: 400 as const };
        team.coachIds = [...new Set(body.coachIds as string[])];
      }
      if (body.active !== undefined) { if (typeof body.active !== "boolean") return { error: "Team active state must be true or false.", status: 400 as const }; team.active = body.active; if (!team.active) { for (const membership of state.teamMemberships ?? []) if (membership.teamId === team.id && !membership.leftAt) membership.leftAt = new Date().toISOString(); delete team.captainId; delete team.viceCaptainId; } }
      team.updatedAt = new Date().toISOString(); recordAudit(state, actor.id, "team.updated", team.id, { active: team.active }); return { team };
    });
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json(result);
  } catch (error) { return errorResponse(error); }
}
