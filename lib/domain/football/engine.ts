import { shootoutStatus, validateShootoutAttempt } from "./shootout.ts";
import { randomUUID } from "node:crypto";
import type { FootballEvent, FootballMatchState, FootballParticipant, FootballPeriod, FootballRules } from "../../types.ts";
import { maximumFootballMinutes, periodBounds } from "./rules.ts";

const sidePlayers = (state: FootballMatchState, side: "home" | "away") => side === "home" ? state.homeXI : state.awayXI;
const benchPlayers = (state: FootballMatchState, side: "home" | "away") => side === "home" ? state.homeBench : state.awayBench;
const opposing = (side: "home" | "away") => side === "home" ? "away" : "home";
const effectiveMinute = (event: FootballEvent) => event.minute + (event.addedMinute ?? 0);

export function createFootballMatch(input: { rules: FootballRules; homeTeamName: string; awayTeamName: string; homeXI: FootballParticipant[]; awayXI: FootballParticipant[]; homeBench?: FootballParticipant[]; awayBench?: FootballParticipant[]; formation?: string; seasonId?: string }, now = new Date().toISOString()): FootballMatchState {
  if (input.homeXI.length !== input.rules.playersPerSide || input.awayXI.length !== input.rules.playersPerSide) throw new Error(`Both starting lineups must have ${input.rules.playersPerSide} players.`);
  const all = [...input.homeXI, ...input.awayXI, ...(input.homeBench ?? []), ...(input.awayBench ?? [])];
  if (all.some((player) => !player.id || !player.name.trim() || player.name.length > 80) || new Set(all.map((player) => player.id)).size !== all.length) throw new Error("All squad members must be named and have unique IDs across the match.");
  if (new Set([input.homeTeamName.trim().toLocaleLowerCase(), input.awayTeamName.trim().toLocaleLowerCase()]).size !== 2 || !input.homeTeamName.trim() || !input.awayTeamName.trim()) throw new Error("Choose two different team names.");
  const benchLimit = input.rules.maxBench ?? 15;
  if ((input.homeBench?.length ?? 0) > benchLimit || (input.awayBench?.length ?? 0) > benchLimit) throw new Error(`Each bench can contain at most ${benchLimit} players for this format.`);
  const formation = input.formation?.trim() || `${input.rules.playersPerSide}-player`; if (formation.length > 24) throw new Error("Formation label must be 24 characters or fewer.");
  return { schemaVersion: 1, revision: 1, phase: "ready", rules: structuredClone(input.rules), homeTeamName: input.homeTeamName.trim(), awayTeamName: input.awayTeamName.trim(), homeXI: structuredClone(input.homeXI), awayXI: structuredClone(input.awayXI), homeBench: structuredClone(input.homeBench ?? []), awayBench: structuredClone(input.awayBench ?? []), formation, events: [], participation: [], corrections: [], seasonId: input.seasonId, updatedAt: now };
}

export function startFootballMatch(state: FootballMatchState, now = new Date().toISOString()): FootballMatchState {
  if (state.phase !== "ready") throw new Error("Football match is not ready to start.");
  const participation = [...state.homeXI, ...state.awayXI].map((player) => ({ playerId: player.id, starter: true, intervals: [{ startMinute: 0, period: state.rules.periods === 4 ? "period_1" as const : "first_half" as const }] }));
  return { ...state, phase: "live", participation, revision: state.revision + 1, updatedAt: now };
}

function activeInterval(state: FootballMatchState, playerId: string, at: number) {
  const participation = state.participation.find((row) => row.playerId === playerId);
  return participation?.intervals.find((interval) => interval.startMinute <= at && (interval.endMinute === undefined || at < interval.endMinute));
}

function closeParticipation(state: FootballMatchState, playerId: string, minute: number) {
  const row = state.participation.find((entry) => entry.playerId === playerId); const interval = row?.intervals.at(-1);
  if (!row || !interval || interval.endMinute !== undefined || minute < interval.startMinute) throw new Error("Player does not have an active participation interval.");
  interval.endMinute = minute;
}

function belowMinimum(state: FootballMatchState) {
  return (["home", "away"] as const).some((side) => {
    const ids = [...sidePlayers(state, side), ...benchPlayers(state, side)].map((p) => p.id);
    return state.participation.filter((p) => ids.includes(p.playerId) && !p.redCarded && p.intervals.at(-1)?.endMinute === undefined).length < state.rules.minimumPlayers;
  });
}

function validateEvent(state: FootballMatchState, event: FootballEvent) {
  if (state.phase !== "live") throw new Error("Football match is not live.");
  if (!event.clientEventId || event.clientEventId.length > 120) throw new Error("A client event ID up to 120 characters is required.");
  if (!Number.isInteger(event.minute) || event.minute < 0 || !Number.isInteger(event.addedMinute ?? 0) || (event.addedMinute ?? 0) < 0 || (event.addedMinute ?? 0) > 30) throw new Error("Match time must use whole non-negative minutes with at most 30 added minutes.");
  const [periodStart, periodEnd] = periodBounds(state.rules, event.period);
  if (event.opportunityId !== undefined && (typeof event.opportunityId !== "string" || event.opportunityId.length < 1 || event.opportunityId.length > 120)) throw new Error("Substitution opportunity IDs must contain 1 to 120 characters.");
  if (event.atHalfTime && (event.type !== "substitution" || !["second_half", "period_3", "extra_second_half"].includes(event.period) || event.minute !== periodStart)) throw new Error("A half-time substitution must be recorded at the configured start of the next period.");
  if (event.period === "shootout") {
    validateShootoutAttempt(state, event);
    if (event.minute < maximumFootballMinutes(state.rules) || event.minute > maximumFootballMinutes(state.rules) + 30) throw new Error("Shootout events must follow the configured match periods.");
  } else if (event.minute < periodStart || event.minute > periodEnd + 15 || effectiveMinute(event) > periodEnd + 30) throw new Error("Event time is outside its configured period and stoppage-time limit.");
  if (event.location && ![event.location.x, event.location.y].every((value) => Number.isFinite(value) && value >= 0 && value <= 1)) throw new Error("Event locations must use normalized coordinates from 0 to 1.");
  if (!(state.homeXI.some((player) => player.id === event.playerId) || state.awayXI.some((player) => player.id === event.playerId) || state.homeBench.some((player) => player.id === event.playerId) || state.awayBench.some((player) => player.id === event.playerId))) throw new Error("Event player is not registered in this match squad.");
  if (event.period !== "shootout" && state.events.some((e) => e.period === "shootout")) throw new Error("Regulation events cannot follow the start of a shootout.");
  const participant = [...state.homeXI, ...state.awayXI, ...state.homeBench, ...state.awayBench].find((player) => player.id === event.playerId)!;
  const playerSide = state.homeXI.concat(state.homeBench).some((player) => player.id === event.playerId) ? "home" : "away";
  if (event.team !== playerSide) throw new Error("Event team must match the player's registered match squad.");
  if (event.period !== "shootout" && state.participation.find((row) => row.playerId === event.playerId)?.redCarded) throw new Error("A sent-off player cannot take part in another match event.");
  if (event.period !== "shootout" && belowMinimum(state)) throw new Error("The match cannot continue below the configured minimum players. Record abandonment and the competition decision.");
  if (event.relatedPlayerId && ![...state.homeXI, ...state.awayXI, ...state.homeBench, ...state.awayBench].some((player) => player.id === event.relatedPlayerId && (event.type === "goal" ? event.ownGoal ? true : playerSide === (state.homeXI.concat(state.homeBench).some((row) => row.id === player.id) ? "home" : "away") : true))) throw new Error("Related player is not an eligible member of the relevant match squad.");
  if (event.relatedPlayerId && !event.ownGoal && event.type !== "substitution" && event.type !== "keeper_change" && event.period !== "shootout" && !activeInterval(state, event.relatedPlayerId, effectiveMinute(event))) throw new Error("Related player was not eligible to participate at the recorded match time.");
  if (event.period !== "shootout" && event.type !== "substitution" && event.type !== "keeper_change" && !activeInterval(state, event.playerId, effectiveMinute(event))) throw new Error("Player was not eligible to participate at the recorded match time.");
  if (["shot", "pass", "dribble", "tackle", "duel", "distribution"].includes(event.type) && !event.outcome) throw new Error(`${event.type} events require an outcome.`);
  if (event.type === "goal" && event.ownGoal && event.relatedPlayerId) throw new Error("Own goals cannot record an assisting player.");
  if (event.type === "goal" && !event.ownGoal && event.relatedPlayerId === event.playerId) throw new Error("A goal scorer cannot be their own recorded assist.");
  if (event.period === "shootout" && !["goal", "shot"].includes(event.type)) throw new Error("Only penalty attempts and outcomes may be recorded during a shootout.");
  if (event.type === "substitution") {
    const player = event.playerId; const incoming = event.relatedPlayerId;
    if (!incoming || !activeInterval(state, player, effectiveMinute(event))) throw new Error("Choose an on-pitch player to substitute off and a bench player to enter.");
    const bench = benchPlayers(state, event.team); const XI = sidePlayers(state, event.team);
    if (!bench.some((row) => row.id === incoming) || !XI.some((row) => row.id === player) || activeInterval(state, incoming, effectiveMinute(event)) || state.participation.find((row) => row.playerId === incoming)?.intervals.length) throw new Error("Substitution must replace an active player with an eligible bench player who has not already left the pitch.");
    const substitutions = state.events.filter((row) => row.type === "substitution" && row.team === event.team).length;
    if (substitutions >= state.rules.maxSubstitutions) throw new Error("Configured substitution limit has been reached.");
    const opportunityKey = (row: FootballEvent) => `${row.period}:${row.opportunityId ?? effectiveMinute(row)}`;
    const previousOpportunities = new Set(state.events.filter((row) => row.type === "substitution" && row.team === event.team && !row.atHalfTime).map(opportunityKey));
    if (!event.atHalfTime && !previousOpportunities.has(opportunityKey(event)) && previousOpportunities.size >= state.rules.substitutionOpportunities) throw new Error("Configured substitution opportunities have been used.");
    const teamIds = [...sidePlayers(state, event.team), ...benchPlayers(state, event.team)].map((row) => row.id);
    const activeCount = state.participation.filter((row) => teamIds.includes(row.playerId) && activeInterval(state, row.playerId, effectiveMinute(event))).length;
    if (activeCount < state.rules.minimumPlayers) throw new Error("A substitution cannot leave fewer than the configured minimum players.");
  }
  if (event.type === "keeper_change" && !participant.keeper) throw new Error("A goalkeeper change must identify a participant designated as a goalkeeper.");
}

export function appendFootballEvent(state: FootballMatchState, input: Omit<FootballEvent, "id" | "recordedAt"> & { id?: string }, now = new Date().toISOString()): { state: FootballMatchState; duplicate: boolean } {
  if (state.events.some((event) => event.clientEventId === input.clientEventId)) return { state, duplicate: true };
  const event: FootballEvent = { ...input, id: input.id ?? randomUUID(), recordedAt: now };
  validateEvent(state, event);
  const priorTime = state.events.at(-1); if (priorTime && effectiveMinute(event) < effectiveMinute(priorTime)) throw new Error("Record events in chronological match-time order; use an audited correction for history.");
  const next = structuredClone(state); next.events.push(event);
  if (event.type === "substitution") {
    closeParticipation(next, event.playerId, effectiveMinute(event));
    const incomingParticipation = next.participation.find((row) => row.playerId === event.relatedPlayerId);
    if (incomingParticipation) incomingParticipation.intervals.push({ startMinute: effectiveMinute(event), period: event.period });
    else next.participation.push({ playerId: event.relatedPlayerId!, starter: false, intervals: [{ startMinute: effectiveMinute(event), period: event.period }] });
    const outgoing = next.participation.find((row) => row.playerId === event.playerId); if (outgoing) outgoing.redCarded = false;
    // Keep the original match roster immutable: participation intervals describe the on-pitch state,
    // while the roster is needed for auditable corrections and historical reports.
  }
  if (event.type === "yellow_card" || event.type === "red_card") {
    const priorYellows = state.events.filter((row) => row.type === "yellow_card" && row.playerId === event.playerId).length;
    const secondYellow = event.type === "yellow_card" && priorYellows >= 1;
    if (event.type === "red_card" || secondYellow) { closeParticipation(next, event.playerId, effectiveMinute(event)); const row = next.participation.find((entry) => entry.playerId === event.playerId); if (row) row.redCarded = true; }
  }
  next.revision += 1; next.updatedAt = now; return { state: next, duplicate: false };
}

export function footballScore(state: FootballMatchState) {
  const score = { home: 0, away: 0, shootoutHome: 0, shootoutAway: 0 };
  for (const event of state.events) if (event.type === "goal") {
    const scoringSide = event.ownGoal ? opposing(event.team) : event.team;
    if (event.period === "shootout") score[scoringSide === "home" ? "shootoutHome" : "shootoutAway"]++;
    else score[scoringSide]++;
  }
  return score;
}

export function finishFootballMatch(state: FootballMatchState, minute: number, now = new Date().toISOString()): FootballMatchState {
  const latestEventMinute = Math.max(0, ...state.events.map(effectiveMinute));
  if (state.phase !== "live" || !Number.isInteger(minute) || minute < state.rules.periodMinutes * state.rules.periods || minute < latestEventMinute || minute > maximumFootballMinutes(state.rules) + 30) throw new Error("A live match and valid completion time at or after the last event are required.");
  if (belowMinimum(state) && !state.events.some(e => e.period === "shootout")) throw new Error("The match cannot be completed normally below the minimum players; record abandonment and the competition decision.");
  const penalties = shootoutStatus(state.events);
  if (state.events.some((e) => e.period === "shootout") && !penalties.complete) throw new Error("Complete the shootout before confirming the match result.");
  const next = structuredClone(state); for (const row of next.participation) { const interval = row.intervals.at(-1); if (interval && interval.endMinute === undefined) interval.endMinute = Math.max(interval.startMinute, minute); }
  next.phase = "completed"; next.durationMinutes = minute; const score = footballScore(next); const tied = score.home === score.away; const shootoutBreaksTie = tied && score.shootoutHome !== score.shootoutAway; const winner = !tied ? score.home > score.away ? "home" : "away" : shootoutBreaksTie ? score.shootoutHome > score.shootoutAway ? "home" : "away" : "draw";
  next.result = { ...score, winner, summary: winner === "draw" ? `Match drawn ${score.home}-${score.away}.` : `${winner === "home" ? next.homeTeamName : next.awayTeamName} won ${score.home}-${score.away}${shootoutBreaksTie ? ` (${score.shootoutHome}-${score.shootoutAway} on penalties)` : ""}.` };
  next.revision += 1; next.updatedAt = now; return next;
}

export function abandonFootballMatch(state: FootballMatchState, reason: string, minute = state.events.at(-1)?.minute ?? 0, now = new Date().toISOString()): FootballMatchState {
  const latestEventMinute = Math.max(0, ...state.events.map(effectiveMinute));
  if (state.phase !== "live" || reason.trim().length < 10 || reason.trim().length > 500 || !Number.isInteger(minute) || minute < latestEventMinute || minute > maximumFootballMinutes(state.rules) + 30) throw new Error("A live match, valid elapsed minute at or after the last event and abandonment reason of 10 to 500 characters are required.");
  const next = structuredClone(state); next.phase = "abandoned"; next.durationMinutes = minute;
  for (const row of next.participation) { const interval = row.intervals.at(-1); if (interval && interval.endMinute === undefined) interval.endMinute = Math.max(interval.startMinute, minute); }
  next.result = { ...footballScore(next), winner: "no_result", summary: reason.trim() }; next.revision += 1; next.updatedAt = now; return next;
}

export function deriveFootballMetrics(state: FootballMatchState) {
  const totalDuration = state.durationMinutes ?? (state.phase === "completed" || state.phase === "abandoned" ? Math.max(...state.participation.flatMap((row) => row.intervals.map((entry) => entry.endMinute ?? entry.startMinute)), 0) : Math.max(0, ...state.events.filter(e => e.period !== "shootout").map(effectiveMinute)));
  const participants = [...state.homeXI, ...state.homeBench, ...state.awayXI, ...state.awayBench];
  const players = Object.fromEntries(participants.map((player) => {
    const intervals = state.participation.find((row) => row.playerId === player.id)?.intervals ?? [];
    const minutes = intervals.reduce((sum, interval) => sum + Math.max(0, (interval.endMinute ?? totalDuration) - interval.startMinute), 0);
    const events = state.events.filter((event) => event.playerId === player.id && event.period !== "shootout");
    const count = (type: FootballEvent["type"]) => events.filter((event) => event.type === type).length;
    const goals = events.filter((event) => event.type === "goal" && !event.ownGoal && event.period !== "shootout").length;
    const assists = state.events.filter((event) => event.type === "goal" && event.relatedPlayerId === player.id && !event.ownGoal && event.period !== "shootout").length;
    const shots = count("shot"), onTarget = events.filter((event) => event.type === "shot" && event.outcome === "on_target").length;
    const passes = events.filter((event) => event.type === "pass"), tackles = events.filter((event) => event.type === "tackle"), duels = events.filter((event) => event.type === "duel");
    const yellowCards = count("yellow_card"), secondYellows = Math.floor(yellowCards / 2); const redCards = count("red_card") + secondYellows;
    return [player.id, { playerId: player.id, minutes, starts: state.participation.find((row) => row.playerId === player.id)?.starter ? 1 : 0, substituteAppearances: intervals.some((interval) => interval.startMinute > 0) ? 1 : 0, goals, assists, shots, shotsOnTarget: onTarget, shotAccuracy: shots ? onTarget / shots * 100 : null, conversion: shots ? goals / shots * 100 : null, goalsPer90: minutes ? goals * 90 / minutes : null, assistsPer90: minutes ? assists * 90 / minutes : null, passes: passes.length, completedPasses: passes.filter((event) => event.outcome === "success").length, passAccuracy: passes.length ? passes.filter((event) => event.outcome === "success").length / passes.length * 100 : null, tacklesAttempted: tackles.length, tacklesWon: tackles.filter((event) => event.outcome === "success").length, duels: duels.length, duelsWon: duels.filter((event) => event.outcome === "success").length, interceptions: count("interception"), clearances: count("clearance"), blocks: count("block"), recoveries: count("recovery"), saves: count("save"), yellowCards, redCards, ownGoals: events.filter((event) => event.type === "goal" && event.ownGoal).length, availability: state.participation.some((row) => row.playerId === player.id) ? "available" : "insufficient-data" }];
  }));
  const shotMap = state.events.filter((event) => event.type === "shot" && event.location).map((event) => ({ playerId: event.playerId, team: event.team, ...event.location!, outcome: event.outcome }));
  const passNetwork = state.events.filter((event) => event.type === "pass" && event.outcome === "success" && event.relatedPlayerId).map((event) => ({ from: event.playerId, to: event.relatedPlayerId!, x: event.location?.x ?? null, y: event.location?.y ?? null }));
  return { score: footballScore(state), players, timeline: state.events.map((event) => ({ ...event, effectiveMinute: effectiveMinute(event) })), shotMap, passNetwork, algorithmVersion: "football-event-metrics-v1" };
}

export function correctFootballEvent(state: FootballMatchState, eventId: string, replacement: FootballEvent, reason: string, actorId: string, now = new Date().toISOString()): FootballMatchState {
  if (reason.trim().length < 10 || reason.trim().length > 500) throw new Error("Correction reason must be 10 to 500 characters.");
  const before = state.events.find((event) => event.id === eventId); if (!before) throw new Error("Football event not found.");
  const seed: FootballMatchState = { ...state, phase: "live", events: [], participation: [...state.homeXI, ...state.awayXI].map((player) => ({ playerId: player.id, starter: true, intervals: [{ startMinute: 0, period: state.rules.periods === 4 ? "period_1" as const : "first_half" as const }] })), result: undefined };
  const events = state.events.map((event) => event.id === eventId ? { ...replacement, id: event.id, clientEventId: event.clientEventId, recordedAt: event.recordedAt, correctionOf: event.id, correctionReason: reason.trim() } : event).sort((a, b) => effectiveMinute(a) - effectiveMinute(b));
  let replay = seed;
  for (const event of events) replay = appendFootballEvent(replay, event).state;
  replay.phase = state.phase; replay.revision = state.revision + 1; replay.updatedAt = now; replay.corrections = [...state.corrections, { id: randomUUID(), eventId, actorId, reason: reason.trim(), before, after: events.find((event) => event.id === eventId)!, correctedAt: now }];
  if (state.phase === "completed" || state.phase === "abandoned") for (const row of replay.participation) { const interval = row.intervals.at(-1); if (interval && interval.endMinute === undefined) interval.endMinute = Math.max(interval.startMinute, state.durationMinutes ?? effectiveMinute(events.at(-1)!)); }
  if (state.phase === "completed") { const score = footballScore(replay); const tied = score.home === score.away; const shootoutBreaksTie = tied && score.shootoutHome !== score.shootoutAway; const winner = !tied ? score.home > score.away ? "home" : "away" : shootoutBreaksTie ? score.shootoutHome > score.shootoutAway ? "home" : "away" : "draw"; replay.result = { ...score, winner, summary: winner === "draw" ? `Match drawn ${score.home}-${score.away}.` : `${winner === "home" ? replay.homeTeamName : replay.awayTeamName} won ${score.home}-${score.away}${shootoutBreaksTie ? ` (${score.shootoutHome}-${score.shootoutAway} on penalties)` : ""}.` }; }
  else if (state.phase === "abandoned" && state.result) replay.result = { ...footballScore(replay), winner: "no_result", summary: state.result.summary };
  return replay;
}
