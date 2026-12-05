import type { Store, Match } from "../types.ts";

export function requireMatchAttendance(store: Store, match: Match, playerIds: string[]) {
  const session = store.sessions.find(row=>row.academyId===match.academyId&&row.date===match.date&&row.sport===match.sport&&row.status==="closed");
  if(!session) throw new Error("Close the match-day attendance session for this sport before confirming the lineup.");
  const present = new Set(session.attendance.filter(row=>row.status==="Present").map(row=>row.playerId));
  if(playerIds.some(id=>!session.playerIds.includes(id)||!present.has(id))) throw new Error("Every academy participant must be marked Present in the closed match-day session.");
}
