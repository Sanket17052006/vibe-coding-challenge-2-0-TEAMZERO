import { requireMatchAttendance } from "../../../../../lib/domain/match-attendance";
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { canManageSport, requireRole } from "../../../../../lib/auth";
import { errorResponse, readJsonBody } from "../../../../../lib/http";
import { appendCricketDelivery, createCricketMatchState, cricketMatchResult, deriveInningsScorecard, followOnVictory, replayCricketInnings, startCricketInnings, type DeliveryInput } from "../../../../../lib/domain/cricket/scoring";
import { createCricketRules } from "../../../../../lib/domain/cricket/rules";
import { mutateStore, getStore, recordAudit } from "../../../../../lib/store";
import type { CricketDismissal, CricketParticipant } from "../../../../../lib/types";

type Context = { params: Promise<{ id: string }> };
function responseError(message: string, status = 400) { return NextResponse.json({ error: message }, { status }); }

export async function GET(_request: NextRequest, { params }: Context) {
  try {
    const actor = await requireRole("coach", "player", "scout"); const { id } = await params; const state = await getStore();
    const match = state.matches.find((entry) => entry.id === id && entry.academyId === actor.academyId && entry.sport === "Cricket");
    if (!match) return responseError("Cricket match not found.", 404);
    if (actor.role === "coach" && !canManageSport(actor, "Cricket")) return responseError("You are not assigned to Cricket.", 403);
    if (actor.role === "scout") return responseError("Cricket scorecards are available to academy Players and Coaches only.", 403);
    if (actor.role === "player" && !match.cricket?.homeXI.some((player) => player.academyPlayerId === actor.playerId)) return responseError("You are not on this match's academy squad.", 403);
    const responseMatch = match;
    const scorecards = responseMatch.cricket?.innings.map((innings) => ({ inningsId: innings.id, battingSide: innings.battingSide, scorecard: deriveInningsScorecard(responseMatch.cricket!, innings) })) ?? [];
    const previous = new Map<string, { format: string; size: number; homeIds: string[]; away?: { name: string; keeper?: boolean }[] }>();
    const attendance = actor.role === "coach" ? state.sessions.find(row => row.academyId === actor.academyId && row.sport === "Cricket" && row.date === match.date && row.status === "closed") : undefined;
    if (actor.role === "coach" && !match.cricket) {
      const fixtures = state.matches.filter(row => row.academyId === actor.academyId && row.id !== id && row.sport === "Cricket" && row.date <= match.date && row.cricket)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
      for (const row of fixtures) {
        const { rules, homeXI, awayXI } = row.cricket!;
        const key = rules.format + ":" + rules.playersPerSide;
        const entry = previous.get(key) ?? { format: rules.format, size: rules.playersPerSide, homeIds: homeXI.map(player => player.academyPlayerId ?? player.id) };
        if (!entry.away && row.opponent.trim().toLowerCase() === match.opponent.trim().toLowerCase()) entry.away = awayXI.map(({name, keeper}) => ({ name, keeper }));
        previous.set(key, entry);
      }
    }
    const presentIds = attendance?.attendance.filter(row => row.status === "Present" && attendance.playerIds.includes(row.playerId)).map(row => row.playerId);
    return NextResponse.json({ match: responseMatch, scorecards, previous: [...previous.values()], presentIds }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest, { params }: Context) {
  try {
    const actor = await requireRole("coach"); const { id } = await params; const body = await readJsonBody(request);
    if (!body || typeof body.action !== "string") return responseError("Provide a Cricket match action.");
    const state = await getStore(); const found = state.matches.find((entry) => entry.id === id && entry.academyId === actor.academyId && entry.sport === "Cricket");
    if (!found) return responseError("Cricket match not found.", 404);
    if (!canManageSport(actor, "Cricket")) return responseError("You are not assigned to Cricket.", 403);
    if (body.action !== "configure" && !found.cricket) return responseError("Configure Cricket rules, lineups and toss before scoring.", 409);
    if (body.action !== "configure" && found.cricket?.phase === "completed" && !["correctDelivery","undoDelivery"].includes(body.action)) return responseError("The match is complete.", 409);
    if (body.action === "delivery" && typeof body.clientEventId === "string" && found.cricket?.innings.some((innings) => innings.deliveries.some((delivery) => delivery.clientEventId === body.clientEventId))) return NextResponse.json({ duplicate: true, cricket: found.cricket });
    if (body.action !== "configure" && body.expectedRevision !== found.cricket?.revision) return responseError("The scorecard changed. Refresh before recording another action.", 409);

    const result = await mutateStore((draft) => {
      const match = draft.matches.find((entry) => entry.id === id && entry.academyId === actor.academyId && entry.sport === "Cricket");
      if (!match) return { error: "Cricket match not found.", status: 404 };
      if (body.action !== "configure" && body.expectedRevision !== match.cricket?.revision) return { error: "The scorecard changed. Refresh before recording another action.", status: 409 };
      if (body.action === "configure") {
        if (match.cricket) return { error: "Cricket match setup is already saved.", status: 409 };
        const seasonId = typeof body.seasonId === "string" && body.seasonId ? body.seasonId : undefined;
        if (seasonId && !draft.seasons?.some((season) => season.academyId === actor.academyId && season.id === seasonId && season.status === "active")) return { error: "Choose an active season from this academy.", status: 400 };
        const format = body.format;
        if (!(["T10", "T20", "one_day", "multi_day", "custom"] as unknown[]).includes(format)) return { error: "Choose a supported Cricket format.", status: 400 };
        const rules = createCricketRules(format as "T10" | "T20" | "one_day" | "multi_day" | "custom", { playersPerSide: body.playersPerSide as number, maxOversPerInnings: body.maxOversPerInnings as number | undefined, maxOversPerBowler: body.maxOversPerBowler as number | undefined, freeHitOnNoBall: body.freeHitOnNoBall as boolean | undefined, noBallPenalty: body.noBallPenalty as number | undefined, widePenalty: body.widePenalty as number | undefined });
        if (!Array.isArray(body.homePlayerIds) || !Array.isArray(body.awayPlayers) || body.homePlayerIds.some((value) => typeof value !== "string") || body.awayPlayers.some((value) => typeof value !== "string")) return { error: "Send the academy XI as player IDs and the opposition XI as player names.", status: 400 };
        const home: CricketParticipant[] = body.homePlayerIds.map((playerId: string) => {
          const player = draft.players.find((entry) => entry.academyId === actor.academyId && entry.id === playerId && entry.active && (entry.sports ?? [entry.sport]).includes("Cricket"));
          if (!player) throw new Error(`Academy player ${playerId} is not eligible for the Cricket XI.`);
          return { id: player.id, academyPlayerId: player.id, name: player.name, keeper: draft.cricketProfiles?.find((profile) => profile.academyId === actor.academyId && profile.playerId === player.id)?.wicketkeeper };
        });
        requireMatchAttendance(draft, match, home.map(player=>player.id));
        const awayKeeperName = typeof body.awayKeeperName === "string" ? body.awayKeeperName.trim().toLocaleLowerCase() : "";
        const away: CricketParticipant[] = body.awayPlayers.map((name: string, index: number) => ({ id: `opp-${index + 1}`, name: name.trim(), keeper: Boolean(awayKeeperName && name.trim().toLocaleLowerCase() === awayKeeperName) }));
        if (home.length !== rules.playersPerSide || away.length !== rules.playersPerSide || [...home, ...away].some((player) => !player.name || player.name.length > 80) || new Set(home.map((player) => player.id)).size !== home.length) return { error: `Enter ${rules.playersPerSide} unique, named players for each XI.`, status: 400 };
        if (awayKeeperName && !away.some((player) => player.keeper)) return { error: "The opposition wicketkeeper name must exactly match one XI player name.", status: 400 };
        if (!["home", "away"].includes(body.tossWinner) || !["bat", "bowl"].includes(body.tossDecision)) return { error: "Record the toss winner and bat/bowl decision.", status: 400 };
        const cricket = createCricketMatchState({ format: rules.format, playersPerSide: rules.playersPerSide, rules, homeTeamName: match.teamName ?? draft.academies.find((academy) => academy.id === actor.academyId)?.name ?? "Academy", awayTeamName: match.opponent, homeXI: home, awayXI: away, tossWinner: body.tossWinner, tossDecision: body.tossDecision });
        cricket.seasonId = seasonId;
        match.cricket = cricket; recordAudit(draft, actor.id, "cricket.match.configured", match.id, { format: rules.format, playersPerSide: rules.playersPerSide }); return { cricket };
      }
      if (!match.cricket) return { error: "Cricket match is not configured.", status: 409 };
      let cricket = match.cricket;
      const startingRevision = cricket.revision;
      if(["startInnings","delivery"].includes(body.action)) requireMatchAttendance(draft,match,cricket.homeXI.flatMap(player=>player.academyPlayerId?[player.academyPlayerId]:[]));
      if(["startInnings","delivery"].includes(body.action)&&match.date>new Date().toISOString().slice(0,10)) return {error:"Match scoring cannot be recorded before its scheduled date.",status:409};
      if (body.action === "startInnings") {
        match.cricket = startCricketInnings(cricket, { strikerId: String(body.strikerId ?? ""), nonStrikerId: String(body.nonStrikerId ?? ""), bowlerId: String(body.bowlerId ?? ""), followOn: body.followOn === true });
      } else if (body.action === "delivery") {
        const input = body.delivery;
        if (!input || typeof input !== "object" || Array.isArray(input)) return { error: "Send a delivery event." , status: 400 };
        match.cricket = appendCricketDelivery(cricket, input as DeliveryInput, String(body.clientEventId ?? "")).state;
      } else if (body.action === "undoDelivery") {
        const innings = cricket.innings.at(-1), delivery = innings?.deliveries.at(-1);
        if (!innings || !delivery || delivery.id !== body.deliveryId || cricket.phase === "abandoned" || innings.endedReason === "declared") return { error: "Only the latest delivery of the current innings can be undone.", status: 409 };
        match.cricket = replayCricketInnings(cricket, innings.id, innings.deliveries.slice(0,-1));
        match.cricket.corrections.push({id:randomUUID(),inningsId:innings.id,deliveryId:delivery.id,actorId:actor.id,reason:"Undo last delivery",before:delivery,after:null,correctedAt:new Date().toISOString()});
      } else if (body.action === "correctDelivery") {
        const innings = cricket.innings.find((entry) => entry.id === body.inningsId); const prior = innings?.deliveries.find((entry) => entry.id === body.deliveryId);
        const reason = typeof body.reason === "string" ? body.reason.trim() : "";
        if (!innings || !prior || reason.length < 10 || reason.length > 500 || !body.delivery || typeof body.delivery !== "object") return { error: "Choose a delivery and provide a correction reason from 10 to 500 characters.", status: 400 };
        const after = { ...body.delivery, id: prior.id, clientEventId: prior.clientEventId, recordedAt: prior.recordedAt, correctionOf: prior.id, correctionReason: reason } as typeof prior;
        const events = innings.deliveries.map((entry) => entry.id === prior.id ? after : entry);
        match.cricket = replayCricketInnings(cricket, innings.id, events);
        match.cricket.corrections.push({ id: randomUUID(), inningsId: innings.id, deliveryId: prior.id, actorId: actor.id, reason, before: prior, after, correctedAt: new Date().toISOString() });
      } else if (body.action === "reviseTarget") {
        const innings = cricket.innings.at(-1); const target = body.target; const reason = typeof body.reason === "string" ? body.reason.trim() : "";
        if (!innings?.started || innings.completed || innings.target === undefined || !Number.isInteger(target) || Number(target) <= deriveInningsScorecard(cricket, innings).total || Number(target) > 100000 || reason.length < 10 || reason.length > 500) return { error: "Set a future positive chase target and explain the official competition adjustment (10 to 500 characters).", status: 400 };
        innings.target = Number(target);
      } else if (body.action === "endInnings") {
        const innings = cricket.innings.at(-1);
        if (!innings?.started || innings.completed || cricket.rules.format !== "multi_day" || body.reason !== "declared") return { error: "Only an active multi-day innings may be declared closed.", status: 400 };
        innings.completed = true; innings.endedReason = "declared";
      } else if (body.action === "abandon") {
        const reason = typeof body.reason === "string" ? body.reason.trim() : "";
        if (reason.length < 10 || reason.length > 500) return { error: "Explain the abandonment (10 to 500 characters).", status: 400 };
        cricket.phase = "abandoned"; cricket.result = { winner: "no_result", summary: reason, method: "abandoned" };
      } else return { error: "Unknown Cricket scoring action.", status: 400 };
      cricket = match.cricket;
      if (cricket.revision === startingRevision) cricket.revision += 1;
      cricket.updatedAt = new Date().toISOString();
      const completedNormally = cricket.innings.length === cricket.rules.inningsPerSide * 2 && cricket.innings.every((innings) => innings.completed);
      const completedByFollowOn = cricket.rules.inningsPerSide === 2 && cricket.followOnUsed === true && followOnVictory(cricket, cricket.innings);
      if (body.action !== "abandon" && (completedNormally || completedByFollowOn)) { cricket.phase = "completed"; cricket.result = cricketMatchResult(cricket); }
      else if (body.action === "correctDelivery" || body.action === "undoDelivery") { cricket.phase = "in_progress"; cricket.result = undefined; }
      match.status = cricket.phase === "completed" || cricket.phase === "abandoned" ? "played" : "scheduled";
      const totals = {home:0,away:0};
      const runs = new Map<string,number>();
      for(const innings of cricket.innings) {
        const score = deriveInningsScorecard(cricket,innings);
        totals[innings.battingSide] += score.total;
        if(innings.battingSide==="home") for(const [id, batter] of Object.entries(score.batters)) runs.set(id,(runs.get(id)??0)+batter.runs);
      }
      match.lineup = cricket.homeXI.flatMap(player=>player.academyPlayerId?[player.academyPlayerId]:[]);
      match.scores = match.status==="played" ? match.lineup.map(playerId=>({playerId,value:runs.get(playerId)??0})) : [];
      const winner = cricket.result?.winner;
      match.result = cricket.result ? {academyScore:String(totals.home),opponentScore:String(totals.away),outcome:winner==="home"?"win":winner==="away"?"loss":winner==="no_result"?"no-contest":"draw",detail:cricket.result.summary} : undefined;
      recordAudit(draft, actor.id, `cricket.${body.action}`, match.id, { revision: cricket.revision, phase: cricket.phase, reason: typeof body.reason === "string" ? body.reason.slice(0, 500) : null });
      return { cricket };
    });
    if ("error" in result && result.error) return responseError(result.error, result.status ?? 400);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Error && error.name === "Error" && !["UNAUTHENTICATED", "FORBIDDEN"].includes(error.message)) {
      return responseError(error.message === "The academy changed during this save. Refresh the page and try again." ? "The scorecard changed during this save. Refresh and try again." : error.message, error.message.startsWith("The academy changed during this save") ? 409 : 400);
    }
    return errorResponse(error);
  }
}
