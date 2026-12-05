import type { Match } from "../../types.ts";
import { enteredCrease } from "./participation.ts";
import { deriveInningsScorecard } from "./scoring.ts";

/** Prefer the complete event representation while retaining saved score rows as fallback. */
export function distinctCricketMatches(matches: Match[]) {
  const byId = new Map<string, Match>();
  for (const match of matches) {
    const prior = byId.get(match.id);
    if (!prior) { byId.set(match.id, match); continue; }
    const preferNew = (match.status === "played" && prior.status !== "played")
      || (match.status === prior.status && match.cricket?.phase === "completed" && prior.cricket?.phase !== "completed");
    const primary = preferNew ? match : prior;
    const secondary = preferNew ? prior : match;
    const scores = secondary.status === "played"
      ? [...(primary.scores ?? []), ...(secondary.scores ?? []).filter(row => !primary.scores?.some(score => score.playerId === row.playerId))]
      : primary.scores;
    byId.set(match.id, { ...primary, scores });
  }
  return [...byId.values()];
}

export function cricketMatchScore(match: Match, playerId: string): number | null {
  if (match.sport !== "Cricket" || match.status !== "played") return null;
  const cricket = match.cricket;
  if (cricket?.phase === "completed") {
    let recorded = false;
    let runs = 0;
    for (const innings of cricket.innings) {
      const xi = innings.battingSide === "home" ? cricket.homeXI : cricket.awayXI;
      const participant = xi.find(entry => (entry.academyPlayerId ?? entry.id) === playerId);
      if (!participant || !enteredCrease(innings, participant.id)) continue;
      const batter = deriveInningsScorecard(cricket, innings).batters[participant.id];
      if (!batter) continue;
      recorded = true;
      runs += batter.runs;
    }
    if (recorded) return runs;
  }
  const saved = match.scores?.find(row => row.playerId === playerId)?.value;
  return typeof saved === "number" && Number.isFinite(saved) && saved >= 0 ? saved : null;
}
