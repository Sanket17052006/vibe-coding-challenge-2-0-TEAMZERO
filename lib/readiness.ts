import type { Match, Player, Session } from "./types.ts";
import type { Sport } from "./sports.ts";
import { deriveInningsScorecard } from "./domain/cricket/scoring.ts";

export type SportStat = {
  sport: Sport;
  attendance: number;
  matches: number;
  score: number;
  averageRating: number | null;
  ratingCount: number;
  status: "Ready" | "Developing";
};

/** Canonical participation rule for every readiness and reporting view. */
export function playerParticipatedInPlayedMatch(playerId: string, sport: Sport, match: Match): boolean {
  if (match.status !== "played" || match.sport !== sport) return false;
  const hasSavedScore = match.scores.some((score) => score.playerId === playerId);
  if (sport === "Cricket") {
    const isInCricketXI = match.cricket?.phase === "completed" &&
      [...match.cricket.homeXI, ...match.cricket.awayXI].some((entry) => entry.academyPlayerId === playerId || entry.id === playerId);
    return Boolean(isInCricketXI || hasSavedScore);
  }
  const hasFootballParticipation = match.football?.phase === "completed" &&
    match.football.participation.some((entry) => entry.playerId === playerId && entry.intervals.length > 0);
  return match.football?.phase === "completed" ? Boolean(hasFootballParticipation) : hasSavedScore;
}

export function closedSessionsForPlayer(player: Player, sport: Sport, sessions: Session[]): Session[] {
  return sessions.filter((session) =>
    session.status === "closed" &&
    session.sport === sport &&
    (session.playerIds ?? session.attendance.map((row) => row.playerId)).includes(player.id),
  );
}

export function playedMatchesForPlayer(player: Player, sport: Sport, matches: Match[]): Match[] {
  return [...new Map(matches.filter(match => match.academyId === player.academyId && playerParticipatedInPlayedMatch(player.id, sport, match)).map(match => [match.id, match])).values()];
}

export function sportStatsForPlayer(player: Player, sessions: Session[], matches: Match[]): SportStat[] {
  const playerSports = player.sports ?? [player.sport];
  return playerSports.map((sport) => {
    // A session is part of this player's attendance denominator only when
    // they were on its roster. Players added after a session opened must not
    // be marked absent from a session they could not attend.
    const held = closedSessionsForPlayer(player, sport, sessions);
    const present = held.filter((session) => session.attendance.some((row) => row.playerId === player.id && row.status === "Present")).length;
    const played = playedMatchesForPlayer(player, sport, matches);
    const attendance = held.length ? (present / held.length) * 100 : 0;
    const ratings = played.flatMap((match) => match.scores
      .filter((score) => score.playerId === player.id && typeof score.rating === "number" && Number.isFinite(score.rating))
      .map((score) => score.rating as number));
    const averageRating = ratings.length ? Math.round((ratings.reduce((total, rating) => total + rating, 0) / ratings.length) * 10) / 10 : null;
    const ready = attendance >= 75 && played.length >= 2;
    const totalScore = played.reduce((total, match) => {
      if (sport === "Cricket" && match.cricket) {
        const runs = match.cricket.innings.reduce((sum, innings) => {
          const battingXI = innings.battingSide === "home" ? match.cricket!.homeXI : match.cricket!.awayXI;
          return sum + (battingXI.some((entry) => entry.id === player.id) ? deriveInningsScorecard(match.cricket!, innings).batters[player.id]?.runs ?? 0 : 0);
        }, 0);
        return total + runs;
      }
      return total + (match.scores.find((score) => score.playerId === player.id)?.value ?? 0);
    }, 0);
    return {
      sport,
      attendance: Math.floor(attendance * 10) / 10,
      matches: played.length,
      score: totalScore,
      averageRating,
      ratingCount: ratings.length,
      status: ready ? "Ready" as const : "Developing" as const,
    };
  });
}

export function isReadyForSport(player: Player, sport: string, sessions: Session[], matches: Match[]) {
  return player.active && sportStatsForPlayer(player, sessions, matches).some((stat) => stat.sport === sport && stat.status === "Ready");
}
