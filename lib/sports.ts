export const SPORTS = ["Cricket", "Football"] as const;
export type Sport = typeof SPORTS[number];

export function isSupportedSport(value: unknown): value is Sport {
  return typeof value === "string" && (SPORTS as readonly string[]).includes(value);
}

export const SPORT_STAT_FIELDS: Record<Sport, { key: string; label: string }[]> = {
  Football: [{key:"goals",label:"Goals"},{key:"assists",label:"Assists"},{key:"saves",label:"Saves"},{key:"tackles",label:"Tackles"},{key:"yellowCards",label:"Yellow cards"},{key:"redCards",label:"Red cards"}],
  Cricket: [{key:"runs",label:"Runs"},{key:"wickets",label:"Wickets"},{key:"catches",label:"Catches"},{key:"runOuts",label:"Run outs"},{key:"fours",label:"Fours"},{key:"sixes",label:"Sixes"}],
};
/** Aggregate player stats entered on a coach's match result sheet. */
export const MATCH_SUMMARY_STAT_FIELDS: Record<Sport, { key: string; label: string }[]> = {
  Football: [{key:"assists",label:"Assists"},{key:"yellowCards",label:"Yellow cards"},{key:"redCards",label:"Red cards"}],
  Cricket: [{key:"wickets",label:"Wickets"},{key:"catches",label:"Catches"},{key:"runOuts",label:"Run outs"}],
};
export function getMatchSummaryStatFields(value: unknown) {
  return isSupportedSport(value) ? MATCH_SUMMARY_STAT_FIELDS[value] : [];
}
export function getSportStatFields(value: unknown) {
  return isSupportedSport(value) ? SPORT_STAT_FIELDS[value] : [];
}

export const CRICKET_ROLES = ["batter", "bowler", "all_rounder", "wicketkeeper"] as const;
export type CricketRole = typeof CRICKET_ROLES[number];
export const CRICKET_FORMATS = ["T10", "T20", "one_day", "multi_day", "custom"] as const;
export type CricketFormat = typeof CRICKET_FORMATS[number];
export const CRICKET_BATTING_HANDS = ["right", "left", "unknown"] as const;
export const CRICKET_BATTING_PREFERENCES = ["opener", "top_order", "middle_order", "lower_order", "flexible"] as const;
export const CRICKET_BOWLING_ARMS = ["right", "left", "not_applicable", "unknown"] as const;
export const CRICKET_BOWLING_STYLES = ["fast", "fast_medium", "medium_fast", "medium_pace", "off_spin", "leg_spin", "left_arm_orthodox", "left_arm_wrist_spin", "other", "not_applicable"] as const;

export const FOOTBALL_POSITIONS = ["GK", "CB", "LB", "RB", "LWB", "RWB", "CDM", "CM", "CAM", "LM", "RM", "LW", "RW", "CF", "ST"] as const;
export type FootballPosition = typeof FOOTBALL_POSITIONS[number];
export const FOOTBALL_FEET = ["left", "right", "both", "unknown"] as const;
export const FOOTBALL_FORMATS = ["11v11", "9v9", "7v7", "5v5", "custom"] as const;

export function isOneOf<const T extends readonly string[]>(values: T, value: unknown): value is T[number] {
  return typeof value === "string" && (values as readonly string[]).includes(value);
}

export function isISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}
