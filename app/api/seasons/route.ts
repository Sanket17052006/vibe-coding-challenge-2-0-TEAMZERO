import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "../../../lib/auth";
import { errorResponse, readJsonBody } from "../../../lib/http";
import { getStore, mutateStore, recordAudit } from "../../../lib/store";
import { isISODate } from "../../../lib/sports";

export async function GET() {
  try { const actor = await requireRole("coach"); const state = await getStore(); return NextResponse.json({ seasons: (state.seasons ?? []).filter((season) => season.academyId === actor.academyId) }, { headers: { "Cache-Control": "private, no-store" } }); }
  catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireRole("coach"); const body = await readJsonBody(request);
    if (!body) return NextResponse.json({ error: "Send season details as a JSON object." }, { status: 400 });
    const name = typeof body.name === "string" ? body.name.trim() : ""; const startDate = String(body.startDate ?? ""); const endDate = body.endDate ? String(body.endDate) : undefined;
    if (!name || name.length > 80 || !isISODate(startDate) || endDate && (!isISODate(endDate) || endDate < startDate)) return NextResponse.json({ error: "Provide a season name and valid date range." }, { status: 400 });
    const result = await mutateStore((state) => {
      if (state.seasons?.some((season) => season.academyId === actor.academyId && season.name.toLowerCase() === name.toLowerCase())) return { error: "A season with that name already exists.", status: 409 as const };
      const now = new Date().toISOString(); const season = { id: randomUUID(), academyId: actor.academyId, name, startDate, endDate, status: "active" as const, createdAt: now, updatedAt: now };
      state.seasons!.push(season); recordAudit(state, actor.id, "season.created", season.id, { name }); return { season };
    });
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json(result, { status: 201 });
  } catch (error) { return errorResponse(error); }
}
