import { NextRequest, NextResponse } from "next/server";
import { verifyPassword } from "../../../../lib/auth";
import { getStore } from "../../../../lib/store";
import { badRequest, errorResponse, readJsonBody } from "../../../../lib/http";
import { rateLimit, rateLimitByIdentity } from "../../../../lib/rate-limit";
export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody(request); if (!body) return badRequest("Invalid request.");
    const username = String(body.username ?? "").trim().toLowerCase(), password = String(body.password ?? "");
    const limit = await rateLimit(request, "registration-status-ip", "", 20, 900000); if (limit) return limit;
    const accountLimit = await rateLimitByIdentity(request, "registration-status-account", username, 8, 900000); if (accountLimit) return accountLimit;
    if (password.length > 128) return badRequest("Account details could not be verified.", 401);
    const user = (await getStore()).users.find((u) => u.username.toLowerCase() === username);
    if (!user || !(await verifyPassword(password, user.passwordSalt, user.passwordHash))) return badRequest("Account details could not be verified.", 401);
    const status = user.status === "pending" ? user.registrationExpiresAt && Date.parse(user.registrationExpiresAt) <= Date.now() ? "Registration expired" : user.emailVerifiedAt ? "Pending coach approval" : "Pending email verification" : user.status === "active" ? user.email && !user.emailVerifiedAt ? "Pending email verification" : "Approved and active" : user.status === "declined" ? "Registration rejected" : user.status === "suspended" ? "Account suspended" : "Account archived";
    return NextResponse.json({ status, message: "Contact the coach for approval decisions. Email verification and password recovery do not override account restrictions." }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return errorResponse(error); }
}
