import { NextRequest, NextResponse } from "next/server";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { hashPassword, mutateStore, recordAudit } from "../../../../lib/store";
import { badRequest, errorResponse, readJsonBody } from "../../../../lib/http";
import { normalizeEmail, validEmail, issueToken, sendAuthEmail } from "../../../../lib/email-auth";
import { rateLimit } from "../../../../lib/rate-limit";

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody(request); if (!body) return badRequest("Invalid request.");
    const limited = await rateLimit(request, "provision", "", 5, 3600000); if (limited) return limited;
    const configured = process.env.KHELGRID_PROVISION_TOKEN;
    const hash = (s: string) => createHash("sha256").update(s).digest();
    if (!configured || configured.length < 32 || !timingSafeEqual(hash(configured), hash(String(body.token ?? "")))) return badRequest("Provisioning is unavailable.", 403);
    const email = normalizeEmail(body.email), username = String(body.username ?? "").trim().toLowerCase(), password = String(body.password ?? "");
    const name = String(body.displayName ?? "").trim(), academyName = String(body.academyName ?? "").trim();
    if (!validEmail(email) || !/^[a-z0-9._-]{3,32}$/.test(username) || password.length < 12 || password.length > 128 || name.length < 2 || name.length > 60 || academyName.length < 2 || academyName.length > 80) return badRequest("Enter valid coach details and a password of 12–128 characters.");
    const credentials = await hashPassword(password);
    const result = await mutateStore((state) => {
      if (state.academies.length || state.users.some((u) => u.role === "coach")) return { error: "The academy is already provisioned. Use account recovery." };
      const id = randomUUID(), academyId = randomUUID(), now = new Date().toISOString();
      state.academies.push({ id: academyId, name: academyName, location: "", code: randomUUID(), sports: ["Cricket", "Football"], createdAt: now });
      state.users.push({ id, academyId, username, displayName: name, email, role: "coach", status: "active", isOwner: true, coachSports: ["Cricket", "Football"], passwordHash: credentials.hash, passwordSalt: credentials.salt, createdAt: now });
      recordAudit(state, id, "academy.provisioned", academyId);
      return { id };
    });
    if ("error" in result) return badRequest(result.error!, 409);
    const token = await issueToken(result.id, "verify", 86400000);
    let emailSent = true; try { await sendAuthEmail("verify", email, token); } catch { emailSent = false; }
    return NextResponse.json({ provisioned: true, emailSent, message: "Verify the coach email before signing in. Remove KHELGRID_PROVISION_TOKEN from the environment." }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}
