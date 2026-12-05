import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { canManageSport, requireRole } from "../../../lib/auth";
import { errorResponse, readJsonBody } from "../../../lib/http";
import { getStore, mutateStore, recordAudit } from "../../../lib/store";
import type { TrainingWorkload } from "../../../lib/types";

const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
export async function GET(request: NextRequest) {
  try {
    const actor = await requireRole("coach", "player"); const sessionId = request.nextUrl.searchParams.get("sessionId");
    if (!sessionId || sessionId.length > 120) return fail("Choose a valid training session.");
    const store = await getStore(); const session = store.sessions.find((row) => row.id === sessionId && row.academyId === actor.academyId && row.status === "closed");
    if (!session) return fail("Closed training session not found.", 404);
    if (actor.role === "coach" && !canManageSport(actor, session.sport)) return fail("You are not assigned to this sport.", 403);
    if (actor.role === "player" && (!actor.playerId || !session.attendance.some((row) => row.playerId === actor.playerId && row.status === "Present"))) return fail("Workload details are available only to players who attended this session.", 403);
    const workloads = (store.trainingWorkloads ?? []).filter((row) => row.academyId === actor.academyId && row.sessionId === session.id && (actor.role === "coach" || row.playerId === actor.playerId));
    const sessionView = actor.role === "player" ? { id: session.id, date: session.date, sport: session.sport, status: session.status, training: session.training } : session;
    return NextResponse.json({ session: sessionView, workloads }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireRole("coach", "player"); const body = await readJsonBody(request);
    if (!body || body.action !== "workload" || typeof body.sessionId !== "string") return fail("Provide a training workload entry.");
    const durationMinutes = Number(body.durationMinutes), perceivedExertion = Number(body.perceivedExertion);
    if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 600 || !Number.isInteger(perceivedExertion) || perceivedExertion < 0 || perceivedExertion > 10 || body.notes !== undefined && (typeof body.notes !== "string" || body.notes.length > 500) || body.correctionReason !== undefined && (typeof body.correctionReason !== "string" || body.correctionReason.trim().length < 10 || body.correctionReason.length > 500)) return fail("Duration must be 1 to 600 minutes, exertion 0 to 10, notes at most 500 characters, and correction reason 10 to 500 characters.");
    const playerId = actor.role === "player" ? actor.playerId : body.playerId;
    if (typeof playerId !== "string") return fail("Choose a player for this workload.");
    const result = await mutateStore((store) => {
      const session = store.sessions.find((row) => row.id === body.sessionId && row.academyId === actor.academyId && row.status === "closed");
      if (!session) return { error: "Closed training session not found.", status: 404 };
      if (actor.role === "coach" && !canManageSport(actor, session.sport)) return { error: "You are not assigned to this sport.", status: 403 };
      if (actor.role === "player" && (!actor.playerId || playerId !== actor.playerId)) return { error: "Players may record only their own workload.", status: 403 };
      if (!session.attendance.some((row) => row.playerId === playerId && row.status === "Present") || !store.players.some((row) => row.id === playerId && row.academyId === actor.academyId)) return { error: "Workload can be recorded only for a player marked Present.", status: 400 };
      store.trainingWorkloads ??= []; const prior = store.trainingWorkloads.find((row) => row.sessionId === session.id && row.playerId === playerId && row.academyId === actor.academyId);
      const now = new Date().toISOString();
      if (prior) {
        const normalizedNotes = body.notes?.trim();
        if (prior.durationMinutes === durationMinutes && prior.perceivedExertion === perceivedExertion && prior.notes === normalizedNotes) return { workload: prior, corrected: false, duplicate: true };
        if (typeof body.correctionReason !== "string" || body.correctionReason.trim().length < 10) return { error: "Changing a saved workload requires an audit reason of at least 10 characters.", status: 400 };
        const beforeDuration = prior.durationMinutes, beforeExertion = prior.perceivedExertion;
        prior.durationMinutes = durationMinutes; prior.perceivedExertion = perceivedExertion; prior.notes = normalizedNotes; prior.recordedAt = now; prior.actorId = actor.id;
        recordAudit(store, actor.id, "training.workload.corrected", prior.id, { playerId, sessionId: session.id, beforeDuration, beforeExertion, afterDuration: durationMinutes, afterExertion: perceivedExertion, reason: body.correctionReason.trim() }); return { workload: prior, corrected: true, duplicate: false };
      }
      const workload: TrainingWorkload = { id: randomUUID(), academyId: actor.academyId, sessionId: session.id, playerId, sport: session.sport, durationMinutes, perceivedExertion, notes: body.notes?.trim(), recordedAt: now, actorId: actor.id };
      store.trainingWorkloads.push(workload); recordAudit(store, actor.id, "training.workload.recorded", workload.id, { playerId, sessionId: session.id, durationMinutes, perceivedExertion }); return { workload, corrected: false };
    });
    if ("error" in result && result.error) return fail(result.error, result.status ?? 400);
    return NextResponse.json(result, { status: result.corrected || result.duplicate ? 200 : 201 });
  } catch (error) { return errorResponse(error); }
}
