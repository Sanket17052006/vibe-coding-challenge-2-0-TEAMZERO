import { sendAccountNotice } from "../../../../lib/account-email";
import { NextRequest, NextResponse } from "next/server";
import { errorResponse, readJsonBody } from "../../../../lib/http";
import { hashPassword, mutateStore, recordAudit } from "../../../../lib/store";
import { consumePasswordReset, tokenHash } from "../../../../lib/email-auth";
import { rateLimit } from "../../../../lib/rate-limit";

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody(request); if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    const token = String(body.token ?? ""), password = String(body.password ?? ""), confirm = String(body.confirmPassword ?? "");
    const limited = await rateLimit(request, "reset-consume", "", 10, 15 * 60 * 1000); if (limited) return limited;
    if (password.length < 12 || password.length > 128 || password !== confirm) return NextResponse.json({ error: "Passwords must match and contain 12 to 128 characters." }, { status: 400 });
    const credentials = await hashPassword(password);
    const result = await mutateStore((state) => {
      if (!consumePasswordReset(state, token, credentials)) return null;
      const row = state.authTokens?.find((t) => t.kind === "reset" && t.hash === tokenHash(token));
      const user = state.users.find((u) => u.id === row?.userId);
      if (user) recordAudit(state, user.id, "account.password_reset", user.id);
      return { email: user?.email };
    });
    if (result?.email) try { await sendAccountNotice(result.email, "password_reset"); } catch { /* Reset remains committed. */ }
    return result ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "This reset link is invalid or expired. Request a new one." }, { status: 400 });
  } catch (error) { return errorResponse(error); }
}
