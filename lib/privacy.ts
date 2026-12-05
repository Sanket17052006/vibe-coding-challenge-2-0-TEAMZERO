import type { Player } from "./types";

// Minor scouting stays blocked until the app has a guardian identity and an auditable consent flow.
export function canScoutPlayer(player: Pick<Player, "active" | "age">) {
  return player.active && Number.isFinite(player.age) && player.age >= 18;
}
