import { ASSESSMENT_DICTIONARY, ASSESSMENT_RULES_VERSION } from "../../../lib/domain/assessment-rules";
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { canManageSport, requireRole } from "../../../lib/auth";
import { errorResponse, readJsonBody } from "../../../lib/http";
import { getStore, mutateStore, recordAudit } from "../../../lib/store";
import { CRICKET_ROLES, FOOTBALL_POSITIONS, isISODate, isSupportedSport } from "../../../lib/sports";
import type { DevelopmentAssessment, DevelopmentGoal } from "../../../lib/types";

const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
const categories = new Set(["technical", "tactical", "physical", "coach_feedback"]);

export async function GET(request: NextRequest) {
  try {
    const actor = await requireRole("coach", "player");
    const playerId = request.nextUrl.searchParams.get("playerId");
    if (actor.role === "player" && (!actor.playerId || (playerId && playerId !== actor.playerId))) return fail("Player development records are only available to their owner.", 403);
    const store = await getStore();
    if (actor.role === "player" && !store.players.some((p) => p.id === actor.playerId && p.academyId === actor.academyId && p.age >= 18)) return fail("Player-visible development requires verified guardian consent for minors.", 403);
    const targetId = actor.role === "player" ? actor.playerId! : playerId;
    const assessments = (store.developmentAssessments ?? []).filter((row) => row.academyId === actor.academyId && (!targetId || row.playerId === targetId) && (actor.role === "coach" ? canManageSport(actor, row.sport) : row.visibility === "coach_player" && row.playerId === targetId));
    const goals = (store.developmentGoals ?? []).filter((row) => row.academyId === actor.academyId && (!targetId || row.playerId === targetId) && (actor.role === "coach" ? canManageSport(actor, row.sport) : row.playerId === targetId));
    return NextResponse.json({ assessments: assessments.sort((a, b) => b.observedAt.localeCompare(a.observedAt)), goals: goals.sort((a, b) => b.createdAt.localeCompare(a.createdAt)) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireRole("coach");
    const body = await readJsonBody(request);
    if (!body || !["assessment", "goal", "goalStatus"].includes(body.action)) return fail("Provide a valid development record action.");
    const result = await mutateStore((store) => {
      const player = store.players.find((row) => row.id === body.playerId && row.academyId === actor.academyId && row.active);
      if (!player) return { error: "Active academy player not found.", status: 404 };
      if (!isSupportedSport(body.sport) || !(player.sports ?? [player.sport]).includes(body.sport)) return { error: "Player is not registered for this sport.", status: 400 };
      if (!canManageSport(actor, body.sport)) return { error: "You are not assigned to this sport.", status: 403 };
      if (body.action === "assessment") {
        if (!categories.has(body.category) || typeof body.metric !== "string" || !body.metric.trim() || body.metric.trim().length > 80 || typeof body.value !== "number" || !Number.isFinite(body.value) || body.value < 0 || body.value > 100000 || !isISODate(body.observedAt) || (body.sampleSize !== undefined && (!Number.isInteger(body.sampleSize) || body.sampleSize < 1 || body.sampleSize > 100000)) || (body.notes !== undefined && (typeof body.notes !== "string" || body.notes.length > 1000))) return { error: "Assessment needs a supported category, named metric, finite non-negative value, valid date and optional bounded sample and notes.", status: 400 };
        if (body.observedAt > new Date().toISOString().slice(0, 10)) return { error: "Observation date cannot be in the future.", status: 400 };
        const definition = ASSESSMENT_DICTIONARY[body.sport as "Cricket" | "Football"].find((m) => m.id === body.metric);
        if (definition && (body.value < definition.min || body.value > definition.max || body.category !== definition.category || !Number.isInteger(body.sampleSize) || body.sampleSize < 1)) return { error: "This rubric metric requires its category, valid scale and an observed sample size.", status: 400 };
        const visibility = body.visibility === "coach_player" ? "coach_player" : "coach_only";
        if (visibility === "coach_player" && player.age < 18) return { error: "Player-visible development records for under-18s require a verified consent workflow, which is not configured.", status: 409 };
        const allowedRoles = body.sport === "Cricket" ? CRICKET_ROLES : FOOTBALL_POSITIONS;
        const role = body.role === "general" ? "general" : typeof body.role === "string" && allowedRoles.includes(body.role as never) ? body.role : null;
        if (!role) return { error: "Choose a role registered for the selected sport.", status: 400 };
        const row: DevelopmentAssessment = { id: randomUUID(), academyId: actor.academyId, playerId: player.id, sport: body.sport, role, category: body.category, metric: body.metric.trim(), value: body.value, rubricVersion: definition ? ASSESSMENT_RULES_VERSION : undefined, unit: definition?.unit ?? (typeof body.unit === "string" ? body.unit.slice(0, 24) : undefined), observedAt: body.observedAt, sampleSize: body.sampleSize, notes: body.notes?.trim(), visibility, actorId: actor.id };
        store.developmentAssessments ??= []; store.developmentAssessments.push(row); recordAudit(store, actor.id, "development.assessment.created", row.id, { playerId: player.id, sport: row.sport, category: row.category }); return { row };
      }
      if (body.action === "goal") {
        if (typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 120 || (body.description !== undefined && (typeof body.description !== "string" || body.description.length > 500)) || (body.dueDate && !isISODate(body.dueDate))) return { error: "Goal title, description or due date is invalid.", status: 400 };
        const now = new Date().toISOString(); const row: DevelopmentGoal = { id: randomUUID(), academyId: actor.academyId, playerId: player.id, sport: body.sport, title: body.title.trim(), description: body.description?.trim(), dueDate: body.dueDate, status: "active", createdAt: now, updatedAt: now, actorId: actor.id };
        store.developmentGoals ??= []; store.developmentGoals.push(row); recordAudit(store, actor.id, "development.goal.created", row.id, { playerId: player.id, sport: row.sport }); return { row };
      }
      const goal = store.developmentGoals?.find((row) => row.id === body.goalId && row.playerId === player.id && row.academyId === actor.academyId && row.sport === body.sport);
      if (!goal || !["active", "completed", "cancelled"].includes(body.status)) return { error: "Development goal or requested status is invalid.", status: 404 };
      goal.status = body.status; goal.updatedAt = new Date().toISOString(); recordAudit(store, actor.id, "development.goal.status", goal.id, { status: goal.status }); return { row: goal };
    });
    if ("error" in result && result.error) return fail(result.error, result.status ?? 400);
    return NextResponse.json(result, { status: 201 });
  } catch (error) { return errorResponse(error); }
}
