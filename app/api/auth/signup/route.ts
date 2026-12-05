import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { hashPassword, mutateStore, recordAudit } from "../../../../lib/store";
import { badRequest, errorResponse, readJsonBody } from "../../../../lib/http";
import { rateLimit, rateLimitByIdentity } from "../../../../lib/rate-limit";
import { normalizeEmail, validEmail, issueToken, sendAuthEmail } from "../../../../lib/email-auth";
import { availableInvitation } from "../../../../lib/domain/accounts";
import type { User } from "../../../../lib/types";

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody(request);
    if (!body) return badRequest("Send account details as same-origin JSON under 32 KB.");
    const limited = await rateLimit(request, "signup", "", 12, 3600000); if (limited) return limited;
    if (!["player", "scout"].includes(body.role)) return badRequest("Public coach registration is disabled.", 403);
    const email = normalizeEmail(body.email), username = String(body.username ?? "").trim().toLowerCase();
    const password = String(body.password ?? ""), code = String(body.invitationCode ?? body.academyCode ?? "").trim();
    if (!validEmail(email) || !/^[a-z0-9._-]{3,32}$/.test(username) || password.length < 12 || password.length > 128) return badRequest("Enter a valid email, username (3?32 characters) and password (12?128 characters).");
    const emailLimit = await rateLimitByIdentity(request, "signup-email", email, 5, 3600000); if (emailLimit) return emailLimit;
    const credentials = await hashPassword(password);
    const result = await mutateStore((state) => {
      const invitation = availableInvitation(state, code);
      if (!invitation || invitation.role !== body.role || invitation.email && invitation.email !== email) return { error: "Invitation is invalid, expired or unavailable.", status: 400 };
      if (state.users.some((u) => u.username.toLowerCase() === username || u.email && normalizeEmail(u.email) === email)) return { error: "Account details are unavailable. Use account recovery if you already registered.", status: 409 };
      const player = invitation.playerId ? state.players.find((p) => p.id === invitation.playerId && p.academyId === invitation.academyId && !p.archivedAt) : undefined;
      if (invitation.role === "player" && (!player || player.userId || state.users.some((u) => u.playerId === player.id && !["declined", "left", "archived"].includes(u.status)))) return { error: "This player record is unavailable.", status: 409 };
      const name = player?.name ?? String(body.displayName ?? "").trim();
      if (name.length < 2 || name.length > 60) return { error: "Enter a name with 2?60 characters.", status: 400 };
      const now = new Date().toISOString();
      const user: User = { id: randomUUID(), academyId: invitation.academyId, username, displayName: name, role: invitation.role, status: "pending", email, playerId: player?.id, requestedSports: invitation.sports, registrationExpiresAt: new Date(Date.now() + 30 * 86400000).toISOString(), passwordHash: credentials.hash, passwordSalt: credentials.salt, createdAt: now };
      state.users.push(user);
      if (player) player.userId = user.id;
      invitation.usedAt = now; invitation.usedBy = user.id;
      recordAudit(state, user.id, "access.requested", user.id, { role: user.role, invitationId: invitation.id });
      return { user };
    });
    if ("error" in result) return badRequest(result.error!, result.status);
    const token = await issueToken(result.user.id, "verify", 86400000);
    let emailSent = true;
    try { await sendAuthEmail("verify", email, token); } catch { emailSent = false; }
    return NextResponse.json({ pending: true, emailSent, emailMessage: emailSent ? "Verify your email, then wait for coach approval." : "Registration saved. Email delivery is unavailable; request verification again after email setup." }, { status: 202, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return errorResponse(error); }
}
