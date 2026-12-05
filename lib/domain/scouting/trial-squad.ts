import type { Store, TrialSquad, TrialSquadScore } from "../../types.ts";
import { isReadyForSport, playedMatchesForPlayer } from "../../readiness.ts";
import { deriveInningsScorecard } from "../cricket/scoring.ts";

export const trialSquadSize = 5;

export function trialPool(state: Pick<Store, "players" | "sessions" | "matches">, squad: Pick<TrialSquad, "academyId" | "sport">) {
  const { academyId, sport } = squad;
  const sessions = state.sessions.filter(row => row.academyId === academyId);
  const matches = state.matches.filter(row => row.academyId === academyId);
  return state.players.filter(player => player.academyId === academyId && (player.sports ?? [player.sport]).includes(sport)).map(player => {
    const scored = playedMatchesForPlayer(player, sport, matches).flatMap(match => {
      if (sport === "Cricket" && match.cricket?.phase === "completed") {
        const cricket = match.cricket;
        const ids = [...cricket.homeXI, ...cricket.awayXI].filter(row => (row.academyPlayerId ?? row.id) === player.id).map(row => row.id);
        const innings = cricket.innings.flatMap(innings => {
          const card = deriveInningsScorecard(cricket, innings);
          return ids.flatMap(id => {
            const batter = card.batters[id];
            const participated = innings.deliveries.length > 0 && (innings.startStrikerId === id || innings.startNonStrikerId === id || Boolean(batter?.balls || batter?.runs || batter?.out));
            return batter && participated ? [batter.runs] : [];
          });
        });
        return innings.length ? [innings.reduce((sum, runs) => sum + runs, 0)] : [];
      }
      const value = match.scores.find(row => row.playerId === player.id)?.value;
      return typeof value === "number" && Number.isFinite(value) && value >= 0 ? [value] : [];
    });
    const score: TrialSquadScore = { playerId: player.id, average: scored.length ? scored.reduce((sum, value) => sum + value, 0) / scored.length : null, scoredMatches: scored.length };
    return { player, score, ready: player.active && isReadyForSport(player, sport, sessions, matches) };
  }).sort((a, b) => (b.score.average ?? -Infinity) - (a.score.average ?? -Infinity)
    || a.player.name.normalize("NFKC").trim().toLowerCase().localeCompare(b.player.name.normalize("NFKC").trim().toLowerCase(), "en")
    || a.player.id.localeCompare(b.player.id));
}

export function trialReservation(state: Store, squad: Pick<TrialSquad, "id" | "academyId" | "date">, playerId: string) {
  return state.trialSquads?.find(other => other.id !== squad.id && other.academyId === squad.academyId && other.date === squad.date && other.selectedIds.includes(playerId));
}
