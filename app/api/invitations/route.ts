import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "../../../lib/auth";
import { getStore, mutateStore, recordAudit } from "../../../lib/store";
import { badRequest, errorResponse, readJsonBody } from "../../../lib/http";
import { availableInvitation, createInvitation } from "../../../lib/domain/accounts";
import { normalizeEmail, validEmail } from "../../../lib/email-auth";
import { rateLimit } from "../../../lib/rate-limit";

const privateHeaders = { "Cache-Control": "no-store" };
export async function GET() {
  try {
    const actor = await requireRole("coach"), state = await getStore();
    return NextResponse.json({ invitations: (state.invitations ?? []).filter((i) => i.academyId === actor.academyId).map(({ hash: _hash, ...i }) => i) }, { headers: privateHeaders });
  } catch (error) { return errorResponse(error); }
}
export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody(request); if (!body) return badRequest("Send invitation details as JSON.");
    const limited = await rateLimit(request, "invitation", "", 30, 3600000); if (limited) return limited;
    if (body.action === "verify") {
      const state = await getStore(), invitation = availableInvitation(state, String(body.code ?? ""));
      const academy = state.academies.find((a) => a.id === invitation?.academyId);
      if (!invitation || !academy) return badRequest("Invitation is invalid, expired or unavailable.");
      return NextResponse.json({ academy: { name: academy.name, location: academy.location, sports: invitation.sports }, role: invitation.role }, { headers: privateHeaders });
    }
    const actor = await requireRole("coach"); if (!actor.isOwner) return badRequest("Only the authorised coach can manage invitations.", 403);
    const result = await mutateStore((state) => {
      state.invitations ??= [];
      if (body.action === "revoke") {
        const row = state.invitations.find((i) => i.id === body.id && i.academyId === actor.academyId && !i.usedAt);
        if (!row) return { error: "Invitation unavailable." };
        row.revokedAt = new Date().toISOString();
        recordAudit(state, actor.id, "invitation.revoked", row.id);
        return { ok: true };
      }
      const role = body.role === "scout" ? "scout" : body.role === "player" ? "player" : null;
      const player = state.players.find((p) => p.id === body.playerId && p.academyId === actor.academyId && !p.archivedAt);
      if (!role || role === "player" && (!player || player.userId)) return { error: "Choose an unlinked player record or Scout access." };
      const email = body.email ? normalizeEmail(body.email) : undefined;
      if (email && !validEmail(email)) return { error: "Enter a valid email." };
      const sports = Array.isArray(body.sports) ? [...new Set(body.sports)] : player?.sports ?? ["Cricket", "Football"];
      if (!sports.length || sports.some((s) => !["Cricket", "Football"].includes(String(s)))) return { error: "Choose Cricket, Football or both." };
      const expiresAt = body.expiresAt ? String(body.expiresAt) : undefined;
      if (expiresAt && (!Number.isFinite(Date.parse(expiresAt)) || Date.parse(expiresAt) <= Date.now())) return { error: "Expiry must be a future date." };
      if (state.invitations.filter((i) => !i.revokedAt && !i.usedAt && (!i.expiresAt || Date.parse(i.expiresAt) > Date.now())).length >= 200) return { error: "Revoke unused invitations before issuing more." };
      const issued = createInvitation({ academyId: actor.academyId, createdBy: actor.id, role, playerId: role === "player" ? player!.id : undefined, sports: sports as ("Cricket" | "Football")[], email, expiresAt });
      state.invitations.push(issued.invitation);
      recordAudit(state, actor.id, "invitation.created", issued.invitation.id, { role, playerId: issued.invitation.playerId ?? null });
      return { code: issued.code, id: issued.invitation.id };
    });
    return "error" in result ? badRequest(result.error!, 409) : NextResponse.json(result, { headers: privateHeaders });
  } catch (error) { return errorResponse(error); }
}
