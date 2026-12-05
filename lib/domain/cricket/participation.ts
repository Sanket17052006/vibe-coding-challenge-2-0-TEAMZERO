import type { CricketInnings } from "../../types.ts";

export function enteredCrease(innings: CricketInnings, playerId: string) {
  return innings.started && (innings.startStrikerId === playerId || innings.startNonStrikerId === playerId ||
    innings.deliveries.some(delivery => delivery.replacementBatterId === playerId));
}
