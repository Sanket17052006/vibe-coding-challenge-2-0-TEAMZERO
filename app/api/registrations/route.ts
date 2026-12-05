import { NextResponse } from "next/server";
import { requireRole } from "../../../lib/auth";
import { getStore } from "../../../lib/store";
import { errorResponse } from "../../../lib/http";
export async function GET() {
  try {
    const actor = await requireRole("coach"), state = await getStore();
    return NextResponse.json({ registrations: state.users.filter((u) => u.academyId === actor.academyId && u.role !== "coach").map((u) => ({ id: u.id, displayName: u.displayName, email: u.email, emailVerifiedAt: u.emailVerifiedAt, role: u.role, status: u.status, playerId: u.playerId, sports: u.requestedSports ?? state.players.find((p) => p.id === u.playerId)?.sports ?? [], createdAt: u.createdAt, expiresAt: u.registrationExpiresAt, decidedAt: u.decidedAt })), players: state.players.filter((p) => p.academyId === actor.academyId && !p.archivedAt).map((p) => ({ id: p.id, name: p.name, linked: !!p.userId })) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return errorResponse(error); }
}
