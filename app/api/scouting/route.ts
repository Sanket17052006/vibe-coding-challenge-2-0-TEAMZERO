import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { canManageSport, requireRole } from "../../../lib/auth";
import { errorResponse, readJsonBody } from "../../../lib/http";
import { isScoutEligibleForSport } from "../../../lib/domain/scouting/eligibility";
import { getStore, mutateStore, recordAudit } from "../../../lib/store";
import { isSupportedSport } from "../../../lib/sports";
import type { ScoutFavorite, ScoutReport } from "../../../lib/types";

const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
function eligible(store: Awaited<ReturnType<typeof getStore>>, academyId: string, playerId: string, sport: "Cricket" | "Football") {
  const player = store.players.find((row) => row.id === playerId && row.academyId === academyId && (row.sports ?? [row.sport]).includes(sport));
  if (!player || !isScoutEligibleForSport(player, sport, store.sessions.filter((row) => row.academyId === academyId), store.matches.filter((row) => row.academyId === academyId))) return null;
  return player;
}

export async function GET() {
  try {
    const actor = await requireRole("scout", "coach"); const store = await getStore();
    if (actor.role === "coach" && !actor.isOwner && actor.coachSports?.length === 0) return fail("You are not assigned to a sport.", 403);
    const reports = (store.scoutReports ?? []).filter((row) => row.academyId === actor.academyId && (actor.role === "coach" ? canManageSport(actor, row.sport) : row.scoutId === actor.id) && eligible(store, actor.academyId, row.playerId, row.sport));
    const favorites = (store.scoutFavorites ?? []).filter((row) => row.academyId === actor.academyId && (actor.role === "coach" ? canManageSport(actor, row.sport) : row.scoutId === actor.id) && eligible(store, actor.academyId, row.playerId, row.sport));
    return NextResponse.json({ reports, favorites }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireRole("scout"); const body = await readJsonBody(request);
    if (!body || !["favorite", "unfavorite", "report"].includes(body.action) || typeof body.playerId !== "string" || !isSupportedSport(body.sport)) return fail("Choose a supported scouting action, player and sport.");
    const result = await mutateStore((store) => {
      const player = eligible(store, actor.academyId, body.playerId, body.sport);
      if (!player) return { error: "Only Ready adult players in your academy can be shortlisted or reported to Scouts.", status: 403 };
      store.scoutFavorites ??= []; store.scoutReports ??= [];
      if (body.action === "favorite") {
        const existing = store.scoutFavorites.find((row) => row.scoutId === actor.id && row.playerId === player.id && row.sport === body.sport);
        if (existing) return { favorite: existing, duplicate: true };
        const favorite: ScoutFavorite = { id: randomUUID(), academyId: actor.academyId, scoutId: actor.id, playerId: player.id, sport: body.sport, createdAt: new Date().toISOString() };
        store.scoutFavorites.push(favorite); recordAudit(store, actor.id, "scouting.favorite.added", favorite.id, { playerId: player.id, sport: body.sport }); return { favorite };
      }
      if (body.action === "unfavorite") {
        const index = store.scoutFavorites.findIndex((row) => row.academyId === actor.academyId && row.scoutId === actor.id && row.playerId === player.id && row.sport === body.sport);
        if (index < 0) return { removed: false };
        const [favorite] = store.scoutFavorites.splice(index, 1); recordAudit(store, actor.id, "scouting.favorite.removed", favorite.id, { playerId: player.id, sport: body.sport }); return { removed: true };
      }
      if (typeof body.title !== "string" || body.title.trim().length < 3 || body.title.trim().length > 100 || typeof body.notes !== "string" || body.notes.trim().length < 10 || body.notes.length > 2000) return { error: "A scouting report needs a 3 to 100 character title and 10 to 2000 character notes.", status: 400 };
      const now = new Date().toISOString(); const report: ScoutReport = { id: randomUUID(), academyId: actor.academyId, scoutId: actor.id, playerId: player.id, sport: body.sport, title: body.title.trim(), notes: body.notes.trim(), createdAt: now, updatedAt: now };
      store.scoutReports.push(report); recordAudit(store, actor.id, "scouting.report.created", report.id, { playerId: player.id, sport: body.sport }); return { report };
    });
    if ("error" in result && result.error) return fail(result.error, result.status ?? 400);
    return NextResponse.json(result, { status: 201 });
  } catch (error) { return errorResponse(error); }
}
