import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { canManageSport, requireRole } from "../../../lib/auth";
import { badRequest, errorResponse, readJsonBody } from "../../../lib/http";
import { canScoutPlayer } from "../../../lib/privacy";
import { sportStatsForPlayer } from "../../../lib/readiness";
import { displayLabel } from "../../../lib/display-labels";
import { isSupportedSport } from "../../../lib/sports";
import { getStore, mutateStore, recordAudit } from "../../../lib/store";
import { trialPool, trialReservation, trialSquadSize } from "../../../lib/domain/scouting/trial-squad";
import { squadPerformance } from "../../../lib/domain/scouting/squad-performance";
import type { TrialSquad } from "../../../lib/types";

export async function GET() {
  try {
    const actor = await requireRole("coach", "scout", "player");
    const state = await getStore();
    const sessions = state.sessions.filter(row => row.academyId === actor.academyId);
    const matches = state.matches.filter(row => row.academyId === actor.academyId);
    const performance = new Map<string, ReturnType<typeof squadPerformance>>();
    const pools = new Map<TrialSquad["sport"], ReturnType<typeof trialPool>>();
    const squads = (state.trialSquads ?? []).filter(squad => squad.academyId === actor.academyId)
      .sort((a, b) => b.date.localeCompare(a.date)).flatMap<Record<string, unknown>>(squad => {
        if (actor.role === "coach" && !canManageSport(actor, squad.sport)) return [];
        const { id, sport, date, status, revision } = squad;
        const pool = pools.get(squad.sport) ?? trialPool(state, squad);
        pools.set(squad.sport, pool);
        const scores = status === "locked" ? squad.results : pool.map(row => row.score);
        const info = { id, sport, date, status, revision };
        if (actor.role === "player") {
          const own = scores.find(row => row.playerId === actor.playerId);
          return own ? [{ ...info, included: squad.selectedIds.includes(own.playerId), average: own.average, scoredMatches: own.scoredMatches }] : [];
        }
        const card = (row: (typeof pool)[number], includePerformance = false) => {
          const score = scores.find(entry => entry.playerId === row.player.id);
          const profile = sport === "Cricket"
            ? state.cricketProfiles?.find(entry => entry.academyId === actor.academyId && entry.playerId === row.player.id)?.primaryRole
            : state.footballProfiles?.find(entry => entry.academyId === actor.academyId && entry.playerId === row.player.id)?.primaryPosition;
          const stats = sportStatsForPlayer(row.player, sessions, matches).find(entry => entry.sport === sport);
          const position = profile ? displayLabel(profile) : row.player.sport === sport ? displayLabel(row.player.position ?? "") : "";
          const key = sport + ":" + row.player.id;
          if (includePerformance && !performance.has(key)) performance.set(key, squadPerformance(sport, row.player.id, position, matches));
          return { playerId: row.player.id, name: row.player.name, photo: row.player.photoDataUrl,
            position, performance: includePerformance ? performance.get(key) : undefined,
            average: score?.average ?? null, scoredMatches: score?.scoredMatches ?? 0, ready: row.ready,
            playedMatches: stats?.matches ?? null, attendance: actor.role === "coach" ? stats?.attendance ?? null : undefined };
        };
        const selected = squad.selectedIds.flatMap(playerId => {
          const row = pool.find(entry => entry.player.id === playerId);
          if (actor.role === "scout" && (!row?.ready || !canScoutPlayer(row.player))) return [];
          if (row) return [card(row, true)];
          const score = scores.find(entry => entry.playerId === playerId);
          return [{ playerId, name: "Unavailable player", position: "", photo: undefined, performance: undefined, attendance: undefined, ready: false, playedMatches: null,
            average: score?.average ?? null, scoredMatches: score?.scoredMatches ?? 0 }];
        });
        if (actor.role === "scout") return [{ id, sport, date, status, selected }];
        const candidates = status === "draft" ? pool.filter(row => row.ready && !squad.selectedIds.includes(row.player.id)).map(row => {
          const reserved = trialReservation(state, squad, row.player.id);
          return { ...card(row), unavailable: reserved ? `Already assigned to the ${reserved.sport} squad on ${reserved.date}` : undefined };
        }) : [];
        return [{ ...info, selected, candidates, lockedAt: squad.lockedAt, manuallyAdjusted: squad.manuallyAdjusted ?? false }];
      });
    return NextResponse.json({ squads }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireRole("coach");
    const body = await readJsonBody(request);
    if (!body) return badRequest("Provide a trial squad action.");
    const { action, sport, date, id, revision, outgoingId, incomingId } = body;
    const result = await mutateStore(state => {
      const squads = state.trialSquads ?? [];
      const now = new Date().toISOString();
      if (action === "generate") {
        if (!isSupportedSport(sport) || !canManageSport(actor, sport) || !state.academies.some(row => row.id === actor.academyId && row.sports?.includes(sport))) return { error: "Choose a sport offered by this academy.", status: 400 };
        if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) return { error: "Choose a valid trial date.", status: 400 };
        const existing = squads.find(row => row.academyId === actor.academyId && row.date === date && row.sport === sport);
        if (existing?.status === "locked") return { error: "This squad is locked permanently. Open it from squad history.", status: 409 };
        if (existing) return { id: existing.id };
        const squad: TrialSquad = { id: randomUUID(), academyId: actor.academyId, sport, date, status: "draft", selectedIds: [], results: [], revision: 0, createdAt: now, updatedAt: now, createdBy: actor.id };
        const pool = trialPool(state, squad);
        squad.selectedIds = pool.filter(row => row.ready && !trialReservation(state, squad, row.player.id)).slice(0, trialSquadSize).map(row => row.player.id);
        squad.results = pool.map(row => row.score);
        state.trialSquads = [...squads, squad];
        recordAudit(state, actor.id, "trialSquad.generated", squad.id, { sport, date });
        return { id: squad.id };
      }
      const squad = squads.find(row => row.id === id && row.academyId === actor.academyId && canManageSport(actor, row.sport));
      if (!squad) return { error: "Trial squad not found.", status: 404 };
      if (squad.status === "locked") return { error: "This squad is locked permanently.", status: 409 };
      if (revision !== squad.revision) return { error: "The squad changed in another tab. Refresh before saving.", status: 409 };
      const pool = trialPool(state, squad);
      const check = (playerId: string) => {
        const row = pool.find(entry => entry.player.id === playerId);
        if (!row?.ready) return "Select an active player who is Ready in this sport.";
        const reserved = trialReservation(state, squad, playerId);
        return reserved ? `${row.player.name} is already assigned to the ${reserved.sport} squad on ${reserved.date}.` : null;
      };
      if (action === "replace" || action === "remove") {
        if (!squad.selectedIds.includes(outgoingId)) return { error: "Choose a selected player to remove or replace.", status: 400 };
        if (action === "remove") squad.selectedIds = squad.selectedIds.filter(playerId => playerId !== outgoingId);
      }
      if (action === "replace" || action === "add") {
        if (typeof incomingId !== "string" || squad.selectedIds.includes(incomingId) || (action === "add" && squad.selectedIds.length >= trialSquadSize)) return { error: "Choose an unselected player and an available slot.", status: 400 };
        const error = check(incomingId);
        if (error) return { error, status: 409 };
        squad.selectedIds = action === "add" ? [...squad.selectedIds, incomingId] : squad.selectedIds.map(playerId => playerId === outgoingId ? incomingId : playerId);
      }
      if (action === "lock") {
        if (squad.selectedIds.length > trialSquadSize || new Set(squad.selectedIds).size !== squad.selectedIds.length) return { error: "Correct the squad membership before locking.", status: 409 };
        for (const playerId of squad.selectedIds) {
          const error = check(playerId);
          if (error) return { error, status: 409 };
        }
        squad.status = "locked";
        squad.lockedAt = now;
        squad.lockedBy = actor.id;
      } else if (!["add", "remove", "replace"].includes(action)) return { error: "Choose a valid squad action.", status: 400 };
      squad.results = pool.map(row => row.score);
      if (action !== "lock") squad.manuallyAdjusted = true;
      squad.updatedAt = now;
      squad.revision++;
      recordAudit(state, actor.id, "trialSquad." + action, squad.id, { revision: squad.revision });
      return { id: squad.id };
    });
    return "error" in result ? badRequest(result.error ?? "Unable to save squad.", result.status) : NextResponse.json(result);
  } catch (error) { return errorResponse(error); }
}
