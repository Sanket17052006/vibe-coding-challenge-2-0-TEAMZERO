import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { canManageSport, requireRole } from "../../../../../lib/auth";
import { errorResponse, readJsonBody } from "../../../../../lib/http";
import { mutateStore, getStore, recordAudit } from "../../../../../lib/store";
import { activeTeamMember, isEligibleForTeam, validJerseyNumber } from "../../../../../lib/domain/shared/team-rules";

type Context = { params: Promise<{ id: string }> };
export async function GET(_request: NextRequest, { params }: Context) {
  try {
    const actor = await requireRole("coach"); const { id } = await params; const state = await getStore();
    const team = state.teams?.find((entry) => entry.id === id && entry.academyId === actor.academyId);
    if (!team) return NextResponse.json({ error: "Team not found." }, { status: 404 });
    if (!canManageSport(actor, team.sport)) return NextResponse.json({ error: "You are not assigned to this team's sport." }, { status: 403 });
    const members = (state.teamMemberships ?? []).filter((membership) => membership.teamId === id && membership.academyId === actor.academyId);
    return NextResponse.json({ team, members, players: state.players.filter((player) => player.academyId === actor.academyId && members.some((membership) => membership.playerId === player.id && !membership.leftAt)) });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest, { params }: Context) {
  try {
    const actor = await requireRole("coach"); const { id } = await params; const body = await readJsonBody(request);
    if (!body || typeof body.playerId !== "string") return NextResponse.json({ error: "Choose a player to add to the squad." }, { status: 400 });
    const result = await mutateStore((state) => {
      const team = state.teams?.find((entry) => entry.id === id && entry.academyId === actor.academyId && entry.active);
      if (!team) return { error: "Active team not found.", status: 404 as const };
      if (!canManageSport(actor, team.sport)) return { error: "You are not assigned to this team's sport.", status: 403 as const };
      const player = state.players.find((entry) => entry.id === body.playerId && isEligibleForTeam(entry, team, actor.academyId));
      if (!player) return { error: "Player must be active and have approved membership in this sport and academy.", status: 409 as const };
      const memberships = state.teamMemberships!;
      if (memberships.some((entry) => entry.teamId === id && entry.playerId === player.id && !entry.leftAt)) return { error: "Player is already an active member of this team.", status: 409 as const };
      const number = body.jerseyNumber === undefined || body.jerseyNumber === null || body.jerseyNumber === "" ? undefined : Number(body.jerseyNumber);
      if (!validJerseyNumber(number)) return { error: "Jersey number must be a whole number from 0 to 999." , status: 400 as const };
      if (number !== undefined && typeof body.jerseyNumber !== "number" && (typeof body.jerseyNumber !== "string" || !/^\d{1,3}$/.test(body.jerseyNumber))) return { error: "Jersey number must be a whole number from 0 to 999.", status: 400 as const };
      if (number !== undefined && memberships.some((entry) => entry.teamId === id && !entry.leftAt && entry.jerseyNumber === number)) return { error: "That jersey number is already assigned in this team.", status: 409 as const };
      const membership = { id: randomUUID(), academyId: actor.academyId, teamId: id, playerId: player.id, jerseyNumber: number, joinedAt: new Date().toISOString() };
      memberships.push(membership); recordAudit(state, actor.id, "team.member.added", id, { playerId: player.id, jerseyNumber: number ?? null }); return { membership };
    });
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json(result, { status: 201 });
  } catch (error) { return errorResponse(error); }
}

export async function DELETE(request: NextRequest, { params }: Context) {
  try {
    const actor = await requireRole("coach"); const { id } = await params; const body = await readJsonBody(request);
    if (!body || typeof body.playerId !== "string") return NextResponse.json({ error: "Choose a squad member to remove." }, { status: 400 });
    const result = await mutateStore((state) => {
      const team = state.teams?.find((entry) => entry.id === id && entry.academyId === actor.academyId);
      if (!team) return { error: "Team not found.", status: 404 as const };
      if (!canManageSport(actor, team.sport)) return { error: "You are not assigned to this team's sport.", status: 403 as const };
      const memberships = state.teamMemberships ?? [];
      const member = memberships.find((entry) => entry.teamId === id && entry.academyId === actor.academyId && entry.playerId === body.playerId && !entry.leftAt);
      if (!member || !activeTeamMember(memberships, id, actor.academyId, String(body.playerId))) return { error: "Active squad membership not found.", status: 404 as const };
      member.leftAt = new Date().toISOString();
      if (team.captainId === member.playerId) delete team.captainId;
      if (team.viceCaptainId === member.playerId) delete team.viceCaptainId;
      team.updatedAt = member.leftAt; recordAudit(state, actor.id, "team.member.removed", id, { playerId: member.playerId }); return { membership: member };
    });
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json(result);
  } catch (error) { return errorResponse(error); }
}
