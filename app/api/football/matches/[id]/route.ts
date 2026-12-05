import { requireMatchAttendance } from "../../../../../lib/domain/match-attendance";
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { canManageSport, requireRole } from "../../../../../lib/auth";
import { errorResponse, readJsonBody } from "../../../../../lib/http";
import { appendFootballEvent, abandonFootballMatch, correctFootballEvent, createFootballMatch, deriveFootballMetrics, finishFootballMatch, startFootballMatch } from "../../../../../lib/domain/football/engine";
import { createFootballRules } from "../../../../../lib/domain/football/rules";
import { isScoutEligibleForSport } from "../../../../../lib/domain/scouting/eligibility";
import { getStore, mutateStore, recordAudit } from "../../../../../lib/store";
import type { FootballEvent, FootballFormat, FootballParticipant } from "../../../../../lib/types";

type Context = { params: Promise<{ id: string }> };
const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
const eventTypes = new Set(["goal", "shot", "pass", "dribble", "tackle", "interception", "clearance", "block", "recovery", "duel", "foul", "yellow_card", "red_card", "substitution", "keeper_change", "save", "penalty_faced", "penalty_saved", "claim", "punch", "distribution"]);
const periods = new Set(["first_half", "second_half", "period_1", "period_2", "period_3", "period_4", "extra_first_half", "extra_second_half", "shootout"]);

export async function GET(_request: NextRequest, { params }: Context) {
  try {
    const actor = await requireRole("coach", "player", "scout"); const { id } = await params; const store = await getStore();
    const match = store.matches.find((row) => row.id === id && row.academyId === actor.academyId && row.sport === "Football");
    if (!match) return fail("Football match not found.", 404);
    if (actor.role === "coach" && !canManageSport(actor, "Football")) return fail("You are not assigned to Football.", 403);
    if (actor.role === "player" && !match.football?.participation.some((row) => row.playerId === actor.playerId)) return fail("You are not in this match squad.", 403);
    if (actor.role === "scout") {
      const playerIds = [...(match.football?.homeXI ?? []), ...(match.football?.awayXI ?? []), ...(match.football?.homeBench ?? []), ...(match.football?.awayBench ?? [])].map((player) => player.academyPlayerId).filter((value): value is string => Boolean(value));
      const squadPlayers = playerIds.map((playerId) => store.players.find((row) => row.id === playerId && row.academyId === actor.academyId)).filter((player): player is NonNullable<typeof player> => Boolean(player));
      if (!squadPlayers.length || squadPlayers.some((player) => !isScoutEligibleForSport(player, "Football", store.sessions.filter((row) => row.academyId === actor.academyId), store.matches.filter((row) => row.academyId === actor.academyId)))) return fail("Football match reports are available only when every academy player in the squad is Ready.", 403);
    }
    const fixtures = actor.role === "coach" && !match.football ? store.matches.filter(row => row.academyId === actor.academyId && row.sport === "Football" && row.date <= match.date && row.id !== id && row.football).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)) : [];
    const session = actor.role === "coach" ? store.sessions.find(row => row.academyId === actor.academyId && row.sport === "Football" && row.date === match.date && row.status === "closed") : undefined;
    const attendance = actor.role === "coach" ? session?.attendance.filter(row => session.playerIds.includes(row.playerId)) ?? null : undefined;
    const priorFormats = new Set<string>();
    const priorOpponents = new Set<string>();
    const previous = fixtures.flatMap(row => {
      const { rules, homeXI, homeBench, formation, awayXI, awayBench } = row.football!;
      const key = rules.format + ":" + rules.playersPerSide;
      const sameOpponent = row.opponent.trim().toLowerCase() === match.opponent.trim().toLowerCase();
      const includeAway = sameOpponent && !priorOpponents.has(key);
      if (priorFormats.has(key) && !includeAway) return [];
      priorFormats.add(key);
      if (includeAway) priorOpponents.add(key);
      return [{ rules, homeXI, homeBench, formation, opponent: includeAway ? row.opponent : "", awayXI: includeAway ? awayXI : [], awayBench: includeAway ? awayBench : [] }];
    });
    const profiles = actor.role === "coach" && !match.football ? (store.footballProfiles ?? []).filter(row => row.academyId === actor.academyId).map(({ playerId, primaryPosition, jerseyNumber }) => ({ playerId, primaryPosition, jerseyNumber })) : undefined;
    return NextResponse.json({ match, previous, attendance, profiles, metrics: match.football ? deriveFootballMetrics(match.football) : null }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest, { params }: Context) {
  try {
    const actor = await requireRole("coach"); const { id } = await params; const body = await readJsonBody(request);
    if (!body || typeof body.action !== "string") return fail("Provide a Football match action.");
    const found = (await getStore()).matches.find((row) => row.id === id && row.academyId === actor.academyId && row.sport === "Football");
    if (!found) return fail("Football match not found.", 404);
    if (!canManageSport(actor, "Football")) return fail("You are not assigned to Football.", 403);
    if (body.action !== "configure" && !found.football) return fail("Configure Football rules and lineups before recording events.", 409);
    if (body.action === "event" && typeof body.eventId === "string" && found.football?.events.some((event) => event.clientEventId === body.eventId)) return NextResponse.json({ duplicate: true, football: found.football });
    if (body.action !== "configure" && body.expectedRevision !== found.football?.revision) return fail("Match state changed. Refresh before recording another action.", 409);
    const outcome = await mutateStore((draft) => {
      const match = draft.matches.find((row) => row.id === id && row.academyId === actor.academyId && row.sport === "Football");
      if (!match) return { error: "Football match not found.", status: 404 };
      if (body.action !== "configure" && body.expectedRevision !== match.football?.revision) return { error: "Match state changed. Refresh before recording another action.", status: 409 };
      if (body.action === "configure") {
        if (match.football) return { error: "Football match setup is already saved.", status: 409 };
        const format = body.format as FootballFormat;
        const rules = createFootballRules(format, { playersPerSide: body.playersPerSide as number | undefined, minimumPlayers: body.minimumPlayers as number | undefined, periodMinutes: body.periodMinutes as number | undefined, periods: body.periods as 2 | 4 | undefined, maxBench: body.maxBench as number | undefined, maxSubstitutions: body.maxSubstitutions as number | undefined, substitutionOpportunities: body.substitutionOpportunities as number | undefined, extraTime: body.extraTime as boolean | undefined, extraTimePeriodMinutes: body.extraTimePeriodMinutes as number | undefined, shootout: body.shootout as boolean | undefined });
        const idLists = [body.homePlayerIds, body.homeBenchIds];
        if (idLists.some((list) => list !== undefined && (!Array.isArray(list) || list.some((value) => typeof value !== "string"))) || !Array.isArray(body.awayPlayers) || body.awayPlayers.some((value) => typeof value !== "string") || !Array.isArray(body.awayBench) || body.awayBench.some((value) => typeof value !== "string")) return { error: "Send academy lineup IDs and named opposition lineup/bench entries.", status: 400 };
        const academyParticipant = (playerId: string): FootballParticipant => {
          const player = draft.players.find((row) => row.id === playerId && row.academyId === actor.academyId && row.active && (row.sports ?? [row.sport]).includes("Football"));
          if (!player) throw new Error("Every academy squad member must be active and registered for Football.");
          const profile = draft.footballProfiles?.find((row) => row.playerId === player.id && row.academyId === actor.academyId);
          return { id: player.id, academyPlayerId: player.id, name: player.name, position: profile?.primaryPosition, keeper: profile?.goalkeeper || profile?.primaryPosition === "GK" };
        };
        const homeXI = (body.homePlayerIds as string[]).map(academyParticipant); const homeBench = ((body.homeBenchIds as string[] | undefined) ?? []).map(academyParticipant);
        requireMatchAttendance(draft, match, [...homeXI,...homeBench].map(player=>player.id));
        if (typeof body.awayKeeperIndex !== "undefined" && (!Number.isInteger(body.awayKeeperIndex) || body.awayKeeperIndex < 0 || body.awayKeeperIndex >= body.awayPlayers.length)) return { error: "Select an opposition goalkeeper from the starting lineup.", status: 400 };
        const awayXI = (body.awayPlayers as string[]).map((name, index) => ({ id: `opp-start-${index + 1}`, name: name.trim(), keeper: body.awayKeeperIndex !== undefined ? index === body.awayKeeperIndex : name.trim().toLocaleLowerCase() === String(body.awayKeeperName ?? "").trim().toLocaleLowerCase() && Boolean(body.awayKeeperName) }));
        const awayBench = (body.awayBench as string[]).map((name, index) => ({ id: `opp-bench-${index + 1}`, name: name.trim() }));
        const seasonId = typeof body.seasonId === "string" && body.seasonId ? body.seasonId : undefined;
        if (seasonId && !draft.seasons?.some((row) => row.id === seasonId && row.academyId === actor.academyId && row.status === "active")) return { error: "Choose an active academy season.", status: 400 };
        if (body.awayKeeperName && !awayXI.some((player) => player.keeper)) return { error: "Opposition goalkeeper name must match a starting player.", status: 400 };
        const football = createFootballMatch({ rules, homeTeamName: match.teamName ?? draft.academies.find((row) => row.id === actor.academyId)?.name ?? "Academy", awayTeamName: match.opponent, homeXI, awayXI, homeBench, awayBench, formation: typeof body.formation === "string" ? body.formation : undefined, seasonId });
        match.football = football; recordAudit(draft, actor.id, "football.match.configured", match.id, { format, playersPerSide: rules.playersPerSide }); return { football };
      }
      if (!match.football) return { error: "Football match has not been configured.", status: 409 };
      let football = match.football;
      if(["start","event","finish"].includes(body.action)) requireMatchAttendance(draft,match,[...football.homeXI,...football.homeBench].flatMap(player=>player.academyPlayerId?[player.academyPlayerId]:[]));
      if(["start","event","finish"].includes(body.action)&&match.date>new Date().toISOString().slice(0,10)) return {error:"Match events cannot be recorded before the scheduled date.",status:409};
      if (body.action === "start") football = startFootballMatch(football);
      else if (body.action === "event") {
        if (!body.event || typeof body.event !== "object" || Array.isArray(body.event) || !eventTypes.has(body.event.type) || !periods.has(body.event.period) || !["home", "away"].includes(body.event.team)) return { error: "Provide a valid Football match event.", status: 400 };
        const event = { ...body.event, clientEventId: String(body.eventId ?? ""), id: randomUUID() } as Omit<FootballEvent, "recordedAt">;
        football = appendFootballEvent(football, event).state;
      } else if (body.action === "finish") football = finishFootballMatch(football, Number(body.minute));
      else if (body.action === "abandon") football = abandonFootballMatch(football, String(body.reason ?? ""), Number(body.minute));
      else if (body.action === "correctEvent") {
        const event = football.events.find((row) => row.id === body.eventId);
        if (!event || !body.replacement || typeof body.replacement !== "object" || Array.isArray(body.replacement)) return { error: "Choose an existing event and valid replacement data.", status: 400 };
        football = correctFootballEvent(football, event.id, { ...body.replacement, id: event.id, clientEventId: event.clientEventId, recordedAt: event.recordedAt } as FootballEvent, String(body.reason ?? ""), actor.id);
      } else return { error: "Unknown Football action.", status: 400 };
      match.football = football; match.status = ["completed", "abandoned"].includes(football.phase) ? "played" : "scheduled";
      const metrics = deriveFootballMetrics(football);
      match.lineup = football.homeXI.flatMap(player=>player.academyPlayerId?[player.academyPlayerId]:[]);
      const participated = new Set(football.participation.filter(row=>row.intervals.length).map(row=>row.playerId));
      match.scores = match.status==="played" ? [...football.homeXI,...football.homeBench].flatMap(player=>player.academyPlayerId&&participated.has(player.id)?[{playerId:player.academyPlayerId,value:metrics.players[player.id]?.goals??0}]:[]) : [];
      if (football.phase === "completed") match.result = { academyScore: String(football.result?.home ?? 0), opponentScore: String(football.result?.away ?? 0), outcome: football.result?.winner === "home" ? "win" : football.result?.winner === "away" ? "loss" : football.result?.winner === "draw" ? "draw" : "no-contest", detail: football.result?.summary };
      recordAudit(draft, actor.id, `football.${body.action}`, match.id, { revision: football.revision, phase: football.phase, reason: typeof body.reason === "string" ? body.reason.slice(0, 500) : null }); return { football };
    });
    if ("error" in outcome && outcome.error) return fail(outcome.error, outcome.status ?? 400);
    return NextResponse.json(outcome);
  } catch (error) {
    if (error instanceof Error && error.name === "Error" && !["UNAUTHENTICATED", "FORBIDDEN"].includes(error.message)) return fail(error.message);
    return errorResponse(error);
  }
}
