import { sendAccountNotice } from "../../../../lib/account-email";
import { NextRequest, NextResponse } from "next/server";
import { requireRole, publicUser } from "../../../../lib/auth";
import { badRequest, errorResponse, readJsonBody } from "../../../../lib/http";
import { mutateStore, recordAudit } from "../../../../lib/store";
import { decideRegistration } from "../../../../lib/domain/accounts";
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireRole("coach"); if (!actor.isOwner) return badRequest("Only the authorised coach can approve or reject registrations.", 403); const { id } = await params;
    const body = await readJsonBody(request);
    if (!body || !["active", "declined"].includes(body.status) || body.sports !== undefined && (!Array.isArray(body.sports) || body.sports.some((s: unknown) => typeof s !== "string"))) return badRequest("Choose approve or reject and valid sports.");
    const result = await mutateStore((state) => {
      const decision = decideRegistration(state, actor, id, body.status === "active", body.sports);
      if ("error" in decision) return decision;
      recordAudit(state, actor.id, body.status === "active" ? "access.approved" : "access.declined", id, { sports: decision.user.requestedSports?.join(", ") ?? "" });
      return { user: publicUser(decision.user), email: decision.user.email };
    });
    if ("error" in result) return badRequest(result.error, 409);
    let emailSent = false;
    if (result.email) try { await sendAccountNotice(result.email, body.status === "active" ? "approved" : "rejected"); emailSent = true; } catch { /* Decision stays saved; delivery can fail independently. */ }
    return NextResponse.json({ user: result.user, emailSent });
  } catch (error) { return errorResponse(error); }
}
