import type { Store, Match } from "../types.ts";

export function requireMatchAttendance(store: Store, match: Match, playerIds: string[]) {
  const session = store.sessions.find(row=>row.academyId===match.academyId&&row.date===match.date&&row.sport===match.sport&&row.status==="closed");
  if(!session) throw new Error(`Close the ${match.sport} attendance session for ${match.date} before confirming the lineup.`);
  const present = new Set(session.attendance.filter(row=>row.status==="Present").map(row=>row.playerId));
  const unavailable = playerIds.find(id => !session.playerIds.includes(id) || !present.has(id));
  if (unavailable) {
    const name = store.players?.find(player => player.id === unavailable && player.academyId === match.academyId)?.name ?? "A selected player";
    throw new Error(`${name} is not marked Present for this match date. Choose a player marked Present.`);
  }
}
