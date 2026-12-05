import type { Player } from "./types";
import type { Store } from "./types";
import { isReadyForSport } from "./readiness.ts";

// Minor scouting stays blocked until the app has a guardian identity and an auditable consent flow.
export function canScoutPlayer(player: Pick<Player, "active" | "age">) {
  return player.active && Number.isFinite(player.age) && player.age >= 18;
}

export function canScoutSport(player: Player, sport: string, store: Pick<Store,"sessions"|"matches">) {
  return canScoutPlayer(player) && (player.sports ?? [player.sport]).includes(sport as Player["sport"]) &&
    isReadyForSport(player, sport, store.sessions.filter(row=>row.academyId===player.academyId), store.matches.filter(row=>row.academyId===player.academyId));
}
