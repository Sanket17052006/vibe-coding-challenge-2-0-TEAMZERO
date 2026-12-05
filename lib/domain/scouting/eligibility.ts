import type { Match, Player, Session } from "../../types.ts";
import type { Sport } from "../../sports.ts";
import { canScoutPlayer } from "../../privacy.ts";
import { isReadyForSport } from "../../readiness.ts";

/** Scouts can see a player only when that player is eligible and Ready in this sport. */
export function isScoutEligibleForSport(player: Player, sport: Sport, sessions: Session[], matches: Match[]): boolean {
  return player.active && canScoutPlayer(player) && isReadyForSport(player, sport, sessions, matches);
}
