type Sport = "Cricket" | "Football";
type MatchContext = { academyId: string; date: string; sport: Sport };
type SessionContext = { academyId: string; date: string; sport: Sport; status: "open" | "closed"; playerIds: string[]; attendance: { playerId: string; status: "Present" | "Absent" }[] };
type PlayerContext = { id: string; academyId: string; active: boolean; sport: Sport; sports?: Sport[] };

/** Players who can be scored for a fixture: active, sport-registered, and marked present on its closed session. */
export function getEligibleMatchPlayers<P extends PlayerContext>(match: MatchContext, session: SessionContext | undefined, players: P[]): P[] {
  if (!session || session.academyId !== match.academyId || session.date !== match.date || session.sport !== match.sport || session.status !== "closed") return [];

  const roster = new Set(session.playerIds ?? []);
  const present = new Set(session.attendance.filter((entry) => entry.status === "Present").map((entry) => entry.playerId));
  return players.filter((player) =>
    player.academyId === match.academyId &&
    player.active &&
    roster.has(player.id) &&
    present.has(player.id) &&
    (player.sports ?? [player.sport]).includes(match.sport),
  );
}
