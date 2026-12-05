import type { CricketDismissal, CricketFormat, CricketRules } from "../../types.ts";

export const CRICKET_RULES_VERSION = 1;
export const CRICKET_FORMAT_REGISTRY: Record<CricketFormat, Omit<CricketRules, "id" | "playersPerSide" | "noBallPenalty" | "widePenalty"> & { defaultPlayersPerSide: number }> = {
  T10: { version: CRICKET_RULES_VERSION, format: "T10", ballsPerOver: 6, inningsPerSide: 1, maxOversPerInnings: 10, maxOversPerBowler: 2, freeHitOnNoBall: true, freeHitDismissals: ["run_out", "hit_ball_twice", "obstructing_field"], consecutiveOverBowler: false, defaultPlayersPerSide: 11 },
  T20: { version: CRICKET_RULES_VERSION, format: "T20", ballsPerOver: 6, inningsPerSide: 1, maxOversPerInnings: 20, maxOversPerBowler: 4, freeHitOnNoBall: true, freeHitDismissals: ["run_out", "hit_ball_twice", "obstructing_field"], consecutiveOverBowler: false, defaultPlayersPerSide: 11 },
  one_day: { version: CRICKET_RULES_VERSION, format: "one_day", ballsPerOver: 6, inningsPerSide: 1, maxOversPerInnings: 50, maxOversPerBowler: 10, freeHitOnNoBall: true, freeHitDismissals: ["run_out", "hit_ball_twice", "obstructing_field"], consecutiveOverBowler: false, defaultPlayersPerSide: 11 },
  multi_day: { version: CRICKET_RULES_VERSION, format: "multi_day", ballsPerOver: 6, inningsPerSide: 2, maxOversPerBowler: undefined, followOnMargin: 200, freeHitOnNoBall: false, freeHitDismissals: [], consecutiveOverBowler: false, defaultPlayersPerSide: 11 },
  custom: { version: CRICKET_RULES_VERSION, format: "custom", ballsPerOver: 6, inningsPerSide: 1, maxOversPerInnings: 20, maxOversPerBowler: undefined, freeHitOnNoBall: false, freeHitDismissals: [], consecutiveOverBowler: false, defaultPlayersPerSide: 11 },
};

export const NO_BALL_DISMISSALS: CricketDismissal[] = ["run_out", "hit_ball_twice", "obstructing_field"];
export const WIDE_DISMISSALS: CricketDismissal[] = ["run_out", "stumped", "hit_wicket", "obstructing_field"];

export function createCricketRules(format: CricketFormat, options: { playersPerSide?: number; maxOversPerInnings?: number; maxOversPerBowler?: number; followOnMargin?: number; freeHitOnNoBall?: boolean; noBallPenalty?: number; widePenalty?: number } = {}): CricketRules {
  const base = CRICKET_FORMAT_REGISTRY[format];
  if (!base) throw new Error("Unsupported Cricket format.");
  const playersPerSide = options.playersPerSide ?? base.defaultPlayersPerSide;
  const maxOversPerInnings = options.maxOversPerInnings ?? base.maxOversPerInnings;
  const maxOversPerBowler = options.maxOversPerBowler ?? base.maxOversPerBowler;
  const followOnMargin = options.followOnMargin ?? base.followOnMargin;
  if (!Number.isInteger(playersPerSide) || playersPerSide < 2 || playersPerSide > 11) throw new Error("Players per side must be a whole number from 2 to 11.");
  if (maxOversPerInnings !== undefined && (!Number.isInteger(maxOversPerInnings) || maxOversPerInnings < 1 || maxOversPerInnings > 200)) throw new Error("Innings overs must be a whole number from 1 to 200.");
  if (maxOversPerBowler !== undefined && (!Number.isInteger(maxOversPerBowler) || maxOversPerBowler < 1 || maxOversPerBowler > (maxOversPerInnings ?? 200))) throw new Error("Bowler quota must be a valid whole number of overs.");
  if (followOnMargin !== undefined && (!Number.isInteger(followOnMargin) || followOnMargin < 1 || followOnMargin > 1000)) throw new Error("Follow-on margin must be a whole number from 1 to 1000 runs.");
  const noBallPenalty = options.noBallPenalty ?? 1, widePenalty = options.widePenalty ?? 1;
  if (![noBallPenalty, widePenalty].every((value) => Number.isInteger(value) && value >= 1 && value <= 5)) throw new Error("No-ball and wide penalties must be whole numbers from 1 to 5.");
  return { id: `${format.toLowerCase()}-mcc-${CRICKET_RULES_VERSION}`, ...base, playersPerSide, maxOversPerInnings, maxOversPerBowler, followOnMargin, noBallPenalty, widePenalty, freeHitOnNoBall: options.freeHitOnNoBall ?? base.freeHitOnNoBall, freeHitDismissals: [...base.freeHitDismissals] };
}
