import type { FootballEvent, FootballMatchState } from "../../types.ts";

/** Completed attempts only: referee-ordered retakes are corrected through the audited replay path. */
export function shootoutStatus(events: FootballEvent[]) {
  const attempts = events.filter((e) => e.period === "shootout"), home = attempts.filter((e) => e.team === "home"), away = attempts.filter((e) => e.team === "away");
  const homeGoals = home.filter((e) => e.type === "goal").length, awayGoals = away.filter((e) => e.type === "goal").length;
  const homeRemaining = Math.max(0, 5 - home.length), awayRemaining = Math.max(0, 5 - away.length);
  const initialRounds = home.length <= 5 && away.length <= 5;
  const winner = initialRounds && homeGoals > awayGoals + awayRemaining ? "home" : initialRounds && awayGoals > homeGoals + homeRemaining ? "away" : home.length >= 5 && home.length === away.length && homeGoals !== awayGoals ? homeGoals > awayGoals ? "home" : "away" : null;
  return { homeAttempts: home.length, awayAttempts: away.length, homeGoals, awayGoals, winner, complete: winner !== null, nextTeam: attempts.length ? attempts.at(-1)!.team === "home" ? "away" : "home" : null };
}
export function validateShootoutAttempt(state: FootballMatchState, event: FootballEvent) {
  if (!event.penalty || event.ownGoal || event.relatedPlayerId || !["goal", "shot"].includes(event.type) || event.type === "shot" && !["off_target", "blocked"].includes(event.outcome ?? "")) throw new Error("Record one penalty goal or missed/saved shot per completed shootout attempt; no assists or own goals.");
  const regularGoals = state.events.filter((e) => e.type === "goal" && e.period !== "shootout");
  const home = regularGoals.filter((e) => (e.ownGoal ? e.team === "away" : e.team === "home")).length;
  if (home * 2 !== regularGoals.length) throw new Error("Only a tied match can proceed to a shootout.");
  const status = shootoutStatus(state.events);
  if (status.complete) throw new Error("The penalty shootout is already decided.");
  if (status.nextTeam && status.nextTeam !== event.team) throw new Error("Teams must take shootout attempts alternately.");
  const eligible = (side: "home" | "away") => {
    const ids = (side === "home" ? state.homeXI.concat(state.homeBench) : state.awayXI.concat(state.awayBench)).map((p) => p.id);
    return state.participation.filter((p) => ids.includes(p.playerId) && !p.redCarded && p.intervals.at(-1)?.endMinute === undefined).map((p) => p.playerId);
  };
  const players = eligible(event.team);
  if (!players.includes(event.playerId)) throw new Error("Shootout takers must be eligible on-pitch players at the end of the match.");
  if (players.length !== eligible(event.team === "home" ? "away" : "home").length) throw new Error("Unequal shootout squads require a referee-confirmed equalisation procedure, which is not yet supported.");
  const previous = state.events.filter((e) => e.period === "shootout" && e.team === event.team), cycle = Math.floor(previous.length / players.length) * players.length;
  if (previous.slice(cycle).some((e) => e.playerId === event.playerId)) throw new Error("Every eligible player must take an attempt before a player repeats.");
}
