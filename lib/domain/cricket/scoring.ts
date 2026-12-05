import { randomUUID } from "node:crypto";
import type { CricketDelivery, CricketInnings, CricketMatchState, CricketParticipant } from "../../types.ts";
import { NO_BALL_DISMISSALS, WIDE_DISMISSALS } from "./rules.ts";

export type DeliveryInput = Omit<CricketDelivery, "id" | "recordedAt" | "correctionOf" | "correctionReason"> & { id?: string };
export type InningsScorecard = { total: number; wickets: number; legalBalls: number; overs: string; strikerId?: string; nonStrikerId?: string; currentBowlerId?: string; extras: { wide: number; noBall: number; byes: number; legByes: number; penalty: number }; batters: Record<string, { runs: number; balls: number; fours: number; sixes: number; out: boolean; dismissal?: string }>; bowlers: Record<string, { legalBalls: number; conceded: number; wickets: number; wides: number; noBalls: number; overs: string }>; fielders: Record<string, { catches: number; runOuts: number; stumpings: number }>; wicketkeepers: Record<string, { catches: number; stumpings: number }>; fallOfWickets: { wicket: number; score: number; legalBalls: number; playerId: string; dismissal: string }[]; partnerships: { wicket: number; playerIds: string[]; runs: number; balls: number }[]; runProgression: { legalBalls: number; runs: number; over: number }[]; wagonWheel: { playerId: string; x: number; y: number; runs: number }[]; pitchMap: { bowlerId: string; x: number; y: number; wicket: boolean }[]; freeHitPending: boolean; completed: boolean; endedReason?: CricketInnings["endedReason"]; };

const int = (value: unknown, min = 0, max = 100) => Number.isInteger(value) && Number(value) >= min && Number(value) <= max;
const teamXi = (match: CricketMatchState, side: "home" | "away") => side === "home" ? match.homeXI : match.awayXI;
const overLabel = (balls: number, ballsPerOver: number) => `${Math.floor(balls / ballsPerOver)}.${balls % ballsPerOver}`;
const bowlerGetsWicket = (dismissal: string) => !["run_out", "obstructing_field", "hit_ball_twice", "retired_hurt", "timed_out"].includes(dismissal);

export function createCricketMatchState(input: { format: CricketMatchState["rules"]["format"]; playersPerSide: number; maxOversPerInnings?: number; maxOversPerBowler?: number; freeHitOnNoBall?: boolean; homeTeamName: string; awayTeamName: string; homeXI: CricketParticipant[]; awayXI: CricketParticipant[]; tossWinner: "home" | "away"; tossDecision: "bat" | "bowl"; rules: CricketMatchState["rules"] }, now = new Date().toISOString()): CricketMatchState {
  if (input.homeXI.length !== input.rules.playersPerSide || input.awayXI.length !== input.rules.playersPerSide) throw new Error(`Both playing XIs must have ${input.rules.playersPerSide} players.`);
  if (new Set([...input.homeXI, ...input.awayXI].map((player) => player.id)).size !== input.homeXI.length + input.awayXI.length) throw new Error("Player IDs must be unique across both XIs.");
  const battingSide = input.tossDecision === "bat" ? input.tossWinner : input.tossWinner === "home" ? "away" : "home";
  return { schemaVersion: 1, revision: 1, phase: "tossed", rules: input.rules, homeTeamName: input.homeTeamName.trim(), awayTeamName: input.awayTeamName.trim(), homeXI: structuredClone(input.homeXI), awayXI: structuredClone(input.awayXI), tossWinner: input.tossWinner, tossDecision: input.tossDecision, innings: [{ id: randomUUID(), battingSide, bowlingSide: battingSide === "home" ? "away" : "home", started: false, completed: false, deliveries: [], dismissals: [], retiredPlayerIds: [] }], corrections: [], updatedAt: now };
}

export function startCricketInnings(state: CricketMatchState, input: { strikerId: string; nonStrikerId: string; bowlerId: string; followOn?: boolean }, now = new Date().toISOString()): CricketMatchState {
  if (!["tossed", "in_progress"].includes(state.phase)) throw new Error("The match is not ready to start an innings.");
  let prior = state.innings.at(-1);
  let followOnUsed = state.followOnUsed ?? false;
  if (!prior || state.innings.length > state.rules.inningsPerSide * 2 || prior.started && !prior.completed) throw new Error("Complete the current innings before starting another.");
  if (state.innings.length >= state.rules.inningsPerSide * 2) throw new Error("The configured innings limit has been reached.");
  if (prior.completed) {
    const firstBatting = state.innings[0].battingSide;
    let battingSide: "home" | "away";
    if (state.rules.inningsPerSide === 2 && state.innings.length === 2) {
      const firstTotal = deriveInningsScorecard(state, state.innings[0]).total;
      const secondTotal = deriveInningsScorecard(state, state.innings[1]).total;
      const lead = firstTotal - secondTotal;
      const eligible = state.rules.followOnMargin !== undefined && lead >= state.rules.followOnMargin;
      if (input.followOn && !eligible) throw new Error("The follow-on is not available under this competition's configured lead threshold.");
      if (input.followOn && eligible) { battingSide = firstBatting === "home" ? "away" : "home"; followOnUsed = true; }
      else battingSide = firstBatting;
    } else if (state.rules.inningsPerSide === 2 && state.innings.length === 3) battingSide = followOnUsed ? firstBatting : firstBatting === "home" ? "away" : "home";
    else battingSide = firstBatting === "home" ? "away" : "home";
    prior = { id: randomUUID(), battingSide, bowlingSide: battingSide === "home" ? "away" : "home", started: false, completed: false, deliveries: [], dismissals: [], retiredPlayerIds: [] };
    if (state.innings.length + 1 === state.rules.inningsPerSide * 2) {
      const totals = { home: 0, away: 0 };
      for (const innings of state.innings) totals[innings.battingSide] += deriveInningsScorecard(state, innings).total;
      prior.target = Math.max(1, totals[prior.bowlingSide] - totals[prior.battingSide] + 1);
    }
  }
  const batters = teamXi(state, prior.battingSide).map((player) => player.id), bowlers = teamXi(state, prior.bowlingSide).map((player) => player.id);
  if (input.strikerId === input.nonStrikerId || !batters.includes(input.strikerId) || !batters.includes(input.nonStrikerId) || !bowlers.includes(input.bowlerId)) throw new Error("Choose two distinct eligible batters and an eligible bowler.");
  if (prior.dismissals.some((dismissal) => dismissal.kind === "wicket" && (dismissal.playerId === input.strikerId || dismissal.playerId === input.nonStrikerId))) throw new Error("A dismissed batter cannot return to the crease.");
  const innings = { ...prior, started: true, startStrikerId: input.strikerId, startNonStrikerId: input.nonStrikerId, startBowlerId: input.bowlerId };
  const inningsList = state.innings.at(-1)?.completed ? [...state.innings, innings] : [...state.innings.slice(0, -1), innings];
  return { ...state, followOnUsed, phase: "in_progress", innings: inningsList, revision: state.revision + 1, updatedAt: now };
}

export function deriveInningsScorecard(state: CricketMatchState, innings: CricketInnings): InningsScorecard {
  const xi = teamXi(state, innings.battingSide), battingIds = new Set(xi.map((player) => player.id));
  const batters: InningsScorecard["batters"] = Object.fromEntries(xi.map((player) => [player.id, { runs: 0, balls: 0, fours: 0, sixes: 0, out: false }]));
  const bowlers: InningsScorecard["bowlers"] = {};
  const score: InningsScorecard = { total: 0, wickets: 0, legalBalls: 0, overs: "0.0", extras: { wide: 0, noBall: 0, byes: 0, legByes: 0, penalty: 0 }, batters, bowlers, fielders: {}, wicketkeepers: {}, fallOfWickets: [], partnerships: [], runProgression: [], wagonWheel: [], pitchMap: [], freeHitPending: false, completed: innings.completed, endedReason: innings.endedReason };
  let striker = innings.startStrikerId, nonStriker = innings.startNonStrikerId, currentBowler = innings.startBowlerId;
  const bowlerOvers = new Map<string, Set<number>>();
  let partnershipRuns = 0, partnershipBalls = 0, partnershipWicket = 1;
  let partnershipPlayerIds = [striker!, nonStriker!];
  for (const event of innings.deliveries) {
    if (!striker || !nonStriker || striker === nonStriker) throw new Error("Innings has invalid batter state.");
    const { batRuns, completedRuns, wideRuns, noBallRuns, byeRuns, legByeRuns, penaltyRuns } = event;
    if (![batRuns, completedRuns, wideRuns, noBallRuns, byeRuns, legByeRuns, penaltyRuns].every((value) => int(value))) throw new Error("Delivery has invalid run values.");
    const wide = wideRuns > 0, noBall = noBallRuns > 0;
    if (wide && noBall || wide && (byeRuns || legByeRuns || batRuns) || byeRuns && legByeRuns || (byeRuns || legByeRuns) && batRuns) throw new Error("Delivery extras are mutually inconsistent.");
    if (noBall && noBallRuns < state.rules.noBallPenalty || wide && wideRuns < state.rules.widePenalty) throw new Error("Delivery is missing its configured penalty run.");
    if (event.deadBall && (batRuns || wideRuns || noBallRuns || byeRuns || legByeRuns || penaltyRuns || event.dismissal)) throw new Error("A dead ball before play cannot also score or dismiss a batter.");
    if (event.bowlerId !== currentBowler) {
      const legalInCurrentOver = score.legalBalls % state.rules.ballsPerOver;
      if (legalInCurrentOver !== 0) throw new Error("The same bowler must complete an over.");
      if (event.bowlerId === [...bowlerOvers.entries()].find(([, overs]) => overs.has(Math.floor(score.legalBalls / state.rules.ballsPerOver) - 1))?.[0]) throw new Error("A bowler cannot bowl consecutive overs.");
      currentBowler = event.bowlerId;
    }
    if (!bowlerOvers.has(currentBowler!)) bowlerOvers.set(currentBowler!, new Set());
    const over = Math.floor(score.legalBalls / state.rules.ballsPerOver);
    bowlerOvers.get(currentBowler!)!.add(over);
    if (state.rules.maxOversPerBowler !== undefined && bowlerOvers.get(currentBowler!)!.size > state.rules.maxOversPerBowler) throw new Error("Bowler has exceeded the configured over quota.");
    if (!teamXi(state, innings.bowlingSide).some((player) => player.id === currentBowler)) throw new Error("Bowler must belong to the bowling XI.");
    if (!bowlers[currentBowler!]) bowlers[currentBowler!] = { legalBalls: 0, conceded: 0, wickets: 0, wides: 0, noBalls: 0, overs: "0.0" };
    const bowler = bowlers[currentBowler!];
    const legal = !wide && !noBall && !event.deadBall;
    const total = batRuns + wideRuns + noBallRuns + byeRuns + legByeRuns + penaltyRuns;
    const wasFreeHit = score.freeHitPending;
    if (event.dismissal) {
      if (event.dismissal === "timed_out" || event.dismissal === "retired_hurt") throw new Error(`${event.dismissal.replaceAll("_", " ")} must be recorded as a non-delivery innings event.`);
      if (!event.dismissedPlayerId || !battingIds.has(event.dismissedPlayerId) || batters[event.dismissedPlayerId]?.out || event.dismissedPlayerId !== striker && event.dismissedPlayerId !== nonStriker) throw new Error("Choose an eligible batter who is currently at the crease.");
      if (noBall && !NO_BALL_DISMISSALS.includes(event.dismissal)) throw new Error("That dismissal is not permitted from a No ball under MCC Laws.");
      if (wide && !WIDE_DISMISSALS.includes(event.dismissal)) throw new Error("That dismissal is not permitted from a Wide under MCC Laws.");
      if (wasFreeHit && !state.rules.freeHitDismissals.includes(event.dismissal)) throw new Error("That dismissal is not permitted on a free hit under these playing conditions.");
      const finalWicket = score.wickets + 1 >= state.rules.playersPerSide - 1;
      if (!event.replacementBatterId && !finalWicket) throw new Error("Choose the incoming batter after a dismissal.");
      if (event.fielderId && !teamXi(state, innings.bowlingSide).some((player) => player.id === event.fielderId)) throw new Error("Fielder must belong to the fielding XI.");
      if (["caught", "caught_and_bowled", "stumped"].includes(event.dismissal) && !event.fielderId) throw new Error("Record the credited fielder for a catch or stumping.");
      if (event.dismissal === "stumped" && !teamXi(state, innings.bowlingSide).some((player) => player.id === event.fielderId && player.keeper === true)) throw new Error("Stumping must be credited to the designated wicketkeeper.");
      if (["bowled", "lbw", "caught", "caught_and_bowled", "stumped", "hit_wicket"].includes(event.dismissal) && completedRuns > 0) throw new Error("Completed runs cannot be credited on this dismissal event.");
    }
    score.total += total;
    score.extras.wide += wideRuns; score.extras.noBall += noBallRuns; score.extras.byes += byeRuns; score.extras.legByes += legByeRuns; score.extras.penalty += penaltyRuns;
    batters[striker].balls += legal ? 1 : 0;
    batters[striker].runs += batRuns;
    if (batRuns === 4) batters[striker].fours += 1;
    if (batRuns === 6) batters[striker].sixes += 1;
    bowler.conceded += batRuns + wideRuns + noBallRuns;
    bowler.wides += wideRuns ? 1 : 0; bowler.noBalls += noBallRuns ? 1 : 0;
    bowler.legalBalls += legal ? 1 : 0; score.legalBalls += legal ? 1 : 0;
    partnershipRuns += total; partnershipBalls += legal ? 1 : 0;
    if (event.pitch) score.pitchMap.push({ bowlerId: currentBowler!, ...event.pitch, wicket: Boolean(event.dismissal) });
    if (event.shotAngle !== undefined && batRuns > 0) score.wagonWheel.push({ playerId: striker, x: Math.cos(event.shotAngle * Math.PI / 180), y: Math.sin(event.shotAngle * Math.PI / 180), runs: batRuns });
    if (completedRuns % 2 === 1) [striker, nonStriker] = [nonStriker, striker];
    if (legal && score.legalBalls % state.rules.ballsPerOver === 0) [striker, nonStriker] = [nonStriker, striker];
    if (event.dismissal) {
      score.wickets += 1; batters[event.dismissedPlayerId!].out = true; batters[event.dismissedPlayerId!].dismissal = event.dismissal;
      if (bowlerGetsWicket(event.dismissal) && !noBall && !wide) bowler.wickets += 1;
      score.fallOfWickets.push({ wicket: score.wickets, score: score.total, legalBalls: score.legalBalls, playerId: event.dismissedPlayerId!, dismissal: event.dismissal });
      if (event.fielderId) {
        const fielder = score.fielders[event.fielderId] ??= { catches: 0, runOuts: 0, stumpings: 0 };
        if (["caught", "caught_and_bowled"].includes(event.dismissal)) fielder.catches++;
        if (event.dismissal === "run_out") fielder.runOuts++;
        if (event.dismissal === "stumped") fielder.stumpings++;
        const participant = teamXi(state, innings.bowlingSide).find((player) => player.id === event.fielderId);
        if (participant?.keeper) {
          const keeper = score.wicketkeepers[event.fielderId] ??= { catches: 0, stumpings: 0 };
          if (["caught", "caught_and_bowled"].includes(event.dismissal)) keeper.catches++;
          if (event.dismissal === "stumped") keeper.stumpings++;
        }
      }
      score.partnerships.push({ wicket: partnershipWicket, playerIds: partnershipPlayerIds, runs: partnershipRuns, balls: partnershipBalls });
      partnershipRuns = 0; partnershipBalls = 0; partnershipWicket = score.wickets + 1;
      const incoming = event.replacementBatterId;
      if (incoming) {
        const returned = innings.dismissals.some((dismissal) => dismissal.playerId === incoming && dismissal.kind === "retired_hurt") && !innings.dismissals.some((dismissal) => dismissal.playerId === incoming && dismissal.kind === "return");
        if (!battingIds.has(incoming) || incoming === striker || incoming === nonStriker || batters[incoming]?.out || innings.retiredPlayerIds.includes(incoming) && !returned || innings.dismissals.some((dismissal) => !dismissal.deliveryId && dismissal.atLegalBall <= score.legalBalls && dismissal.playerId === incoming && dismissal.kind === "wicket")) throw new Error("Incoming batter must be eligible and not already dismissed.");
        if (striker === event.dismissedPlayerId) striker = incoming; else if (nonStriker === event.dismissedPlayerId) nonStriker = incoming; else throw new Error("Dismissed batter is not at the crease.");
      }
      partnershipPlayerIds = [striker!, nonStriker!];
    }
    score.freeHitPending = noBall && state.rules.freeHitOnNoBall || wasFreeHit && !legal;
    score.runProgression.push({ legalBalls: score.legalBalls, runs: score.total, over: Math.floor(score.legalBalls / state.rules.ballsPerOver) });
  }
  if (innings.deliveries.length) score.partnerships.push({ wicket: partnershipWicket, playerIds: partnershipPlayerIds, runs: partnershipRuns, balls: partnershipBalls });
  score.overs = overLabel(score.legalBalls, state.rules.ballsPerOver);
  score.strikerId = striker; score.nonStrikerId = nonStriker; score.currentBowlerId = currentBowler;
  for (const bowler of Object.values(bowlers)) bowler.overs = overLabel(bowler.legalBalls, state.rules.ballsPerOver);
  return score;
}

export function appendCricketDelivery(state: CricketMatchState, input: DeliveryInput, clientEventId: string, now = new Date().toISOString()): { state: CricketMatchState; duplicate: boolean } {
  const current = state.innings.at(-1);
  if (!current?.started || current.completed || state.phase !== "in_progress") throw new Error("No active Cricket innings is ready for scoring.");
  if (!clientEventId || clientEventId.length > 120) throw new Error("A client event ID up to 120 characters is required.");
  if (current.deliveries.some((delivery) => delivery.clientEventId === clientEventId)) return { state, duplicate: true };
  if (input.shotAngle !== undefined && (!Number.isFinite(input.shotAngle) || input.shotAngle < 0 || input.shotAngle >= 360)) throw new Error("Shot direction must be from 0 up to 359.99 degrees.");
  if (input.pitch && (![input.pitch.x, input.pitch.y].every((value) => Number.isFinite(value) && value >= 0 && value <= 1))) throw new Error("Pitch location must use normalized coordinates from 0 to 1.");
  const delivery: CricketDelivery = { ...input, id: input.id ?? randomUUID(), clientEventId, recordedAt: now };
  const nextInnings = { ...current, deliveries: [...current.deliveries, delivery] };
  if (delivery.dismissal && delivery.dismissedPlayerId) {
    const kind = delivery.dismissal === "retired_hurt" ? "retired_hurt" : "wicket";
    nextInnings.dismissals = [...nextInnings.dismissals, { id: randomUUID(), playerId: delivery.dismissedPlayerId, kind, deliveryId: delivery.id, atLegalBall: deriveInningsScorecard(state, current).legalBalls, recordedAt: now }];
    if (kind === "retired_hurt") nextInnings.retiredPlayerIds = [...nextInnings.retiredPlayerIds, delivery.dismissedPlayerId];
    else if (current.retiredPlayerIds.includes(delivery.replacementBatterId ?? "")) {
      nextInnings.dismissals.push({ id: randomUUID(), playerId: delivery.replacementBatterId!, kind: "return", deliveryId: delivery.id, atLegalBall: deriveInningsScorecard(state, current).legalBalls, recordedAt: now });
      nextInnings.retiredPlayerIds = nextInnings.retiredPlayerIds.filter((playerId) => playerId !== delivery.replacementBatterId);
    }
  }
  const scorecard = deriveInningsScorecard(state, nextInnings);
  const maxBalls = state.rules.maxOversPerInnings === undefined ? undefined : state.rules.maxOversPerInnings * state.rules.ballsPerOver;
  if (maxBalls !== undefined && scorecard.legalBalls > maxBalls) throw new Error("Innings over limit has been reached.");
  const battersOut = scorecard.wickets >= state.rules.playersPerSide - 1;
  const targetReached = current.target !== undefined && scorecard.total >= current.target;
  const oversComplete = maxBalls !== undefined && scorecard.legalBalls >= maxBalls;
  const completed = battersOut || targetReached || oversComplete;
  const endedReason: CricketInnings["endedReason"] | undefined = battersOut ? "all_out" : targetReached ? "target_reached" : oversComplete ? "overs" : undefined;
  const inningsList = [...state.innings.slice(0, -1), { ...nextInnings, completed, endedReason }];
  const matchCompleted = completed && (inningsList.length === state.rules.inningsPerSide * 2 || state.rules.inningsPerSide === 2 && inningsList.length === 3 && state.followOnUsed === true && followOnVictory(state, inningsList));
  const nextState: CricketMatchState = { ...state, phase: matchCompleted ? "completed" : "in_progress", innings: inningsList, revision: state.revision + 1, updatedAt: now };
  if (matchCompleted) nextState.result = cricketMatchResult(nextState);
  return { state: nextState, duplicate: false };
}

export function followOnVictory(state: CricketMatchState, innings: CricketInnings[]): boolean {
  if (innings.length !== 3 || !innings[2].completed) return false;
  const totals = { home: 0, away: 0 };
  for (const entry of innings) totals[entry.battingSide] += deriveInningsScorecard(state, entry).total;
  const battingSide = innings[2].battingSide;
  return totals[battingSide] > totals[battingSide === "home" ? "away" : "home"];
}

export function cricketMatchResult(state: CricketMatchState): NonNullable<CricketMatchState["result"]> {
  const totals = { home: 0, away: 0 };
  for (const innings of state.innings) totals[innings.battingSide] += deriveInningsScorecard(state, innings).total;
  const winner = totals.home === totals.away ? "tie" : totals.home > totals.away ? "home" : "away";
  const lastInnings = state.innings.at(-1)!;
  const winningInningsCount = state.innings.filter((innings) => innings.battingSide === winner).length;
  const losingInningsCount = state.innings.filter((innings) => innings.battingSide !== winner).length;
  const inningsMargin = state.rules.inningsPerSide === 2 && winner !== "tie" && winningInningsCount > losingInningsCount && totals[winner] > totals[winner === "home" ? "away" : "home"];
  const outcome = winner === "tie" ? { method: "tie" as const, summary: "Match tied." } : winner === lastInnings.battingSide ? { method: "wickets" as const, summary: `${lastInnings.battingSide === "home" ? state.homeTeamName : state.awayTeamName} won by ${state.rules.playersPerSide - 1 - deriveInningsScorecard(state, lastInnings).wickets} wickets.` } : inningsMargin ? { method: "innings" as const, summary: `${winner === "home" ? state.homeTeamName : state.awayTeamName} won by an innings and ${Math.abs(totals.home - totals.away)} runs.` } : { method: "runs" as const, summary: `${winner === "home" ? state.homeTeamName : state.awayTeamName} won by ${Math.abs(totals.home - totals.away)} runs.` };
  return { winner, ...outcome };
}

export function replayCricketInnings(state: CricketMatchState, inningsId: string, replacementEvents: CricketDelivery[]): CricketMatchState {
  const index = state.innings.findIndex((innings) => innings.id === inningsId);
  if (index < 0) throw new Error("Innings not found.");
  if (index < state.innings.length - 1) throw new Error("A later innings depends on this score. Corrections must be made before starting the next innings.");
  const now = new Date().toISOString(); const retired = new Set<string>(); const dismissals: CricketInnings["dismissals"] = [];
  let legalBalls = 0;
  for (const delivery of replacementEvents) {
    if (delivery.dismissal && delivery.dismissedPlayerId) {
    const kind = delivery.dismissal === "retired_hurt" ? "retired_hurt" : "wicket";
    dismissals.push({ id: randomUUID(), playerId: delivery.dismissedPlayerId, kind, deliveryId: delivery.id, atLegalBall: legalBalls, recordedAt: now });
    if (kind === "retired_hurt") retired.add(delivery.dismissedPlayerId);
    if (delivery.replacementBatterId && retired.has(delivery.replacementBatterId)) { dismissals.push({ id: randomUUID(), playerId: delivery.replacementBatterId, kind: "return", deliveryId: delivery.id, atLegalBall: legalBalls, recordedAt: now }); retired.delete(delivery.replacementBatterId); }
    }
    if (!delivery.wideRuns && !delivery.noBallRuns && !delivery.deadBall) legalBalls++;
  }
  const innings = { ...state.innings[index], deliveries: replacementEvents, dismissals, retiredPlayerIds: [...retired], completed: false, endedReason: undefined };
  const score = deriveInningsScorecard(state, innings);
  const maxBalls = state.rules.maxOversPerInnings === undefined ? undefined : state.rules.maxOversPerInnings * state.rules.ballsPerOver;
  const completed = score.wickets >= state.rules.playersPerSide - 1 || score.total >= (innings.target ?? Infinity) || maxBalls !== undefined && score.legalBalls >= maxBalls;
  return { ...state, innings: state.innings.map((item, i) => i === index ? { ...innings, completed, endedReason: completed ? score.wickets >= state.rules.playersPerSide - 1 ? "all_out" : score.total >= (innings.target ?? Infinity) ? "target_reached" : "overs" : undefined } : item), revision: state.revision + 1, updatedAt: new Date().toISOString() };
}
