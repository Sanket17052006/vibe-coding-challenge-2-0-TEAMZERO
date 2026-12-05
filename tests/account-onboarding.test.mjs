import test from "node:test";
import assert from "node:assert/strict";
import { archiveExpiredRegistrations, assertSingleAcademyState, availableInvitation, createInvitation, decideRegistration, isAuthorizedAccount } from "../lib/domain/accounts.ts";
import { consumePasswordReset, emailAllowsLogin, newToken } from "../lib/email-auth.ts";
function fixture() {
  const coach = { id: "coach", academyId: "academy", username: "coach", role: "coach", status: "active" };
  const user = { id: "player-user", academyId: "academy", username: "player", role: "player", status: "pending", playerId: "player", email: "player@example.com", requestedSports: ["Cricket", "Football"] };
  return { academies: [{ id: "academy", sports: ["Cricket", "Football"] }], users: [coach, user], players: [{ id: "player", academyId: "academy", userId: user.id, active: false }], auditEvents: [], matches: [], sessions: [], trials: [], invitations: [] };
}
test("single academy, coach and account identities are enforced; legacy conflicts fail closed", () => {
  const state = fixture(); assert.doesNotThrow(() => assertSingleAcademyState(state));
  assertSingleAcademyState({ ...state, academies: [...state.academies, { id: "archived", archivedAt: "2026-01-01" }] });
  assert.throws(() => assertSingleAcademyState({ ...state, academies: [...state.academies, { id: "extra" }] }), /Single-academy/);
  const conflicted = { ...state, users: [...state.users, { ...state.users[0], id: "second", username: "second" }] };
  assert.throws(() => assertSingleAcademyState(conflicted), /Single-academy/);
  assert.equal(isAuthorizedAccount(conflicted, state.users[0]), false);
  assert.throws(() => assertSingleAcademyState({ ...state, users: [...state.users, { ...state.users[1], id: "duplicate", username: "other", email: "PLAYER@EXAMPLE.COM" }] }), /Duplicate account/);
  assert.throws(() => assertSingleAcademyState({ ...state, users: [...state.users, { ...state.users[1], id: "duplicate", username: "other", email: "other@example.com" }] }), /Player already linked/);
});
test("invitations store hashes and reject expiry, reuse, revocation and archived academy", () => {
  const state = fixture(), issued = createInvitation({ academyId: "academy", role: "player", playerId: "player", sports: ["Cricket"], createdBy: "coach" });
  state.invitations.push(issued.invitation);
  assert.equal(JSON.stringify(state).includes(issued.code), false);
  assert.equal(availableInvitation(state, issued.code)?.id, issued.invitation.id);
  assert.equal(availableInvitation(state, "EXR-2024"), undefined);
  issued.invitation.usedAt = new Date().toISOString(); assert.equal(availableInvitation(state, issued.code), undefined); delete issued.invitation.usedAt;
  issued.invitation.revokedAt = new Date().toISOString(); assert.equal(availableInvitation(state, issued.code), undefined); delete issued.invitation.revokedAt;
  issued.invitation.expiresAt = "2000-01-01"; assert.equal(availableInvitation(state, issued.code), undefined); delete issued.invitation.expiresAt;
  state.academies[0].archivedAt = "2026-01-01"; assert.equal(availableInvitation(state, issued.code), undefined);
});
test("verification alone never grants access, and approval needs verified email and an unexpired request", () => {
  const state = fixture(), [coach, user] = state.users;
  assert.match(decideRegistration(state, coach, user.id, true).error, /verification/);
  user.emailVerifiedAt = "2026-01-01";
  assert.equal(isAuthorizedAccount(state, user), false);
  user.registrationExpiresAt = "2000-01-01"; assert.match(decideRegistration(state, coach, user.id, true).error, /current registration/); delete user.registrationExpiresAt;
  assert.equal(decideRegistration(state, coach, user.id, true, ["Football"]).user.status, "active");
  assert.deepEqual(state.players[0].sports, ["Football"]);
  assert.equal(isAuthorizedAccount(state, user), true);
  assert.match(decideRegistration(state, coach, user.id, true).error, /already decided/);
});
test("scouts cannot approve; rejection releases player link and cannot be reversed by password reset", () => {
  const state = fixture(), [coach, user] = state.users;
  assert.throws(() => decideRegistration(state, { ...coach, role: "scout" }, user.id, true), /FORBIDDEN/);
  user.emailVerifiedAt = "2026-01-01";
  decideRegistration(state, coach, user.id, false);
  assert.equal(state.players[0].userId, undefined);
  for (const status of ["declined", "suspended", "archived", "pending"]) {
    user.status = status;
    const token = newToken(); state.authTokens = [{ userId: user.id, kind: "reset", hash: token.hash, expiresAt: "2100-01-01" }];
    assert.equal(consumePasswordReset(state, token.token, { hash: "new", salt: "new" }), true);
    assert.equal(user.status, status); assert.equal(isAuthorizedAccount(state, user), false);
    assert.equal(consumePasswordReset(state, token.token, { hash: "again", salt: "again" }), false);
  }
});
test("local mode cannot bypass email verification", () => {
  const previous = process.env.KHELGRID_LOCAL_DATA; process.env.KHELGRID_LOCAL_DATA = "1";
  try { assert.equal(emailAllowsLogin({ email: "pending@example.com" }), false); } finally { if (previous === undefined) delete process.env.KHELGRID_LOCAL_DATA; else process.env.KHELGRID_LOCAL_DATA = previous; }
});
test("expiry archives pending registrations, releases links and preserves records and audit history", () => {
  const state = fixture(), user = state.users[1]; user.registrationExpiresAt = "2026-01-01";
  archiveExpiredRegistrations(state, Date.parse("2026-02-01"));
  assert.equal(state.users.length, 2); assert.equal(user.status, "archived"); assert.equal(state.players[0].userId, undefined);
  assert.equal(state.auditEvents[0].details.reason, "expired_pending");
  archiveExpiredRegistrations(state, Date.parse("2026-02-02")); assert.equal(state.auditEvents.length, 1);
});
