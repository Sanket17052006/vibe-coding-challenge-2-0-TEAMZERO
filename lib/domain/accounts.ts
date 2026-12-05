import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Invitation, Store, User } from "../types.ts";

export function assertSingleAcademyState(state: Store) {
  const academies = state.academies.filter((a) => !a.archivedAt);
  const coaches = state.users.filter((u) => u.role === "coach" && u.status === "active");
  if (academies.length > 1 || coaches.length > 1) throw new Error("Single-academy configuration conflict. Archive legacy records through an explicit reviewed maintenance operation.");
  if (coaches.some((u) => !academies.some((a) => a.id === u.academyId))) throw new Error("The active coach must belong to the active academy.");
  const emails = new Set<string>(), usernames = new Set<string>(), players = new Set<string>();
  for (const user of state.users) {
    const email = user.email?.trim().toLowerCase(), username = user.username.trim().toLowerCase();
    if (usernames.has(username) || email && emails.has(email)) throw new Error("Duplicate account identity.");
    usernames.add(username); if (email) emails.add(email);
    if (user.playerId && !["declined", "left", "archived"].includes(user.status)) {
      const key = `${user.academyId}:${user.playerId}`;
      if (players.has(key)) throw new Error("Player already linked to an account.");
      players.add(key);
    }
  }
}

export function isAuthorizedAccount(state: Store, user: User) {
  const academies = state.academies.filter((a) => !a.archivedAt);
  const coaches = state.users.filter((u) => u.role === "coach" && u.status === "active");
  return academies.length === 1 && academies[0].id === user.academyId && coaches.length === 1 && coaches[0].academyId === user.academyId && user.status === "active";
}

export const invitationHash = (code: string) => createHash("sha256").update(code.trim()).digest("hex");
export function createInvitation(input: Omit<Invitation, "id" | "hash" | "createdAt">) {
  const code = randomBytes(32).toString("base64url");
  return { code, invitation: { ...input, id: randomUUID(), hash: invitationHash(code), createdAt: new Date().toISOString() } satisfies Invitation };
}
export function availableInvitation(state: Store, code: string, now = Date.now()) {
  if (code.trim().length < 40 || code.length > 100) return undefined;
  return state.invitations?.find((i) => i.hash === invitationHash(code) && !i.revokedAt && !i.usedAt && (!i.expiresAt || Date.parse(i.expiresAt) > now) && state.academies.some((a) => a.id === i.academyId && !a.archivedAt));
}

export function decideRegistration(state: Store, actor: User, id: string, approve: boolean, sports?: string[], now = Date.now()): { error: string } | { user: User } {
  const storedActor = state.users.find((u) => u.id === actor.id && u.role === "coach" && u.academyId === actor.academyId);
  if (actor.role !== "coach" || !storedActor || !isAuthorizedAccount(state, storedActor)) throw new Error("FORBIDDEN");
  const user = state.users.find((u) => u.id === id && u.academyId === actor.academyId);
  if (!user || user.role === "coach" || user.status !== "pending") return { error: "This request is unavailable or already decided." };
  if (approve && (!user.emailVerifiedAt || user.registrationExpiresAt && Date.parse(user.registrationExpiresAt) <= now)) return { error: "Email verification and a current registration are required before approval." };
  const player = state.players.find((p) => p.id === user.playerId && p.academyId === actor.academyId);
  if (approve && user.role === "player") {
    if (!player || player.userId !== user.id) return { error: "The player link is unavailable." };
    const selected = sports ?? user.requestedSports ?? player.sports ?? [player.sport];
    if (!selected.length || selected.some((s) => !["Cricket", "Football"].includes(s) || !(state.academies.find((a) => a.id === actor.academyId)?.sports ?? []).includes(s as "Cricket" | "Football"))) return { error: "Choose Cricket, Football or both." };
    player.sports = [...new Set(selected)] as typeof player.sports;
    player.sport = player.sports![0]; player.active = true;
  }
  user.status = approve ? "active" : "declined";
  user.decidedAt = new Date(now).toISOString(); user.decidedBy = actor.id;
  user.sessionVersion = (user.sessionVersion ?? 0) + 1;
  if (!approve && player?.userId === user.id) delete player.userId;
  return { user };
}

/** Logical retention only: preserve history and identifiers; never silently delete people. */
export function archiveExpiredRegistrations(state: Store, now = Date.now()) {
  for (const user of state.users) {
    const expiredPending = user.status === "pending" && user.registrationExpiresAt && Date.parse(user.registrationExpiresAt) <= now;
    const retainedRejection = user.status === "declined" && user.decidedAt && Date.parse(user.decidedAt) + 90 * 86400000 <= now;
    if (!expiredPending && !retainedRejection || user.role === "coach") continue;
    user.status = "archived"; user.sessionVersion = (user.sessionVersion ?? 0) + 1;
    const player = state.players.find((p) => p.academyId === user.academyId && p.id === user.playerId && p.userId === user.id);
    if (player) delete player.userId;
    state.authTokens = state.authTokens?.filter((t) => t.userId !== user.id);
    state.auditEvents.push({ id: randomUUID(), academyId: user.academyId, actorId: "system", action: "registration.archived", targetId: user.id, details: { reason: expiredPending ? "expired_pending" : "rejection_retention" }, createdAt: new Date(now).toISOString() });
  }
}
