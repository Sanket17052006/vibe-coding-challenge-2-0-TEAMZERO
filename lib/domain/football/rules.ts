import type { FootballFormat, FootballRules } from "../../types.ts";

export const FOOTBALL_RULES_VERSION = 2;
export const FOOTBALL_RULES_SOURCE = "IFAB Laws of the Game 2026/27, Law 3";
const FORMATS: Record<FootballFormat, { players: number; minutes: number; subs: number }> = {
  "11v11": { players: 11, minutes: 45, subs: 5 },
  "9v9": { players: 9, minutes: 30, subs: 7 },
  "7v7": { players: 7, minutes: 25, subs: 7 },
  "5v5": { players: 5, minutes: 20, subs: 7 },
  custom: { players: 7, minutes: 30, subs: 7 },
};

export function createFootballRules(format: FootballFormat, options: Partial<Pick<FootballRules, "playersPerSide" | "minimumPlayers" | "periodMinutes" | "periods" | "maxBench" | "maxSubstitutions" | "substitutionOpportunities" | "extraTime" | "extraTimePeriodMinutes" | "shootout">> = {}): FootballRules {
  const preset = FORMATS[format];
  if (!preset) throw new Error("Choose a supported Football match format.");
  const playersPerSide = options.playersPerSide ?? preset.players;
  const minimumPlayers = options.minimumPlayers ?? (format === "11v11" ? 7 : Math.min(3, playersPerSide));
  const periodMinutes = options.periodMinutes ?? preset.minutes;
  const periods = options.periods ?? 2;
  const maxBench = options.maxBench ?? 15;
  const maxSubstitutions = options.maxSubstitutions ?? preset.subs;
  const substitutionOpportunities = options.substitutionOpportunities ?? 3;
  const extraTime = options.extraTime ?? false;
  const extraTimePeriodMinutes = options.extraTimePeriodMinutes ?? (extraTime ? 15 : 0);
  if (!Number.isInteger(playersPerSide) || playersPerSide < 3 || playersPerSide > 11) throw new Error("Players per side must be from 3 to 11.");
  if (!Number.isInteger(minimumPlayers) || minimumPlayers < (format === "11v11" ? 7 : 3) || minimumPlayers > playersPerSide) throw new Error(format === "11v11" ? "An 11v11 match cannot start or continue with fewer than seven players." : "Minimum players must be at least 3 and cannot exceed the starting team size.");
  if (!Number.isInteger(periodMinutes) || periodMinutes < 5 || periodMinutes > 90) throw new Error("Each match period must be from 5 to 90 minutes.");
  if (periods !== 2 && periods !== 4) throw new Error("A Football match must use two or four periods.");
  if (extraTime && periods !== 2) throw new Error("Extra time is configured only for two-period match formats.");
  if (!Number.isInteger(maxBench) || maxBench < 0 || maxBench > 15) throw new Error("The substitute bench must be from 0 to 15 players.");
  if (!Number.isInteger(maxSubstitutions) || maxSubstitutions < 0 || maxSubstitutions > 15) throw new Error("Substitution limit must be from 0 to 15.");
  if (!Number.isInteger(substitutionOpportunities) || substitutionOpportunities < 0 || substitutionOpportunities > 8) throw new Error("Substitution opportunities must be from 0 to 8.");
  if (!Number.isInteger(extraTimePeriodMinutes) || extraTimePeriodMinutes < 0 || extraTimePeriodMinutes > 45 || extraTime && extraTimePeriodMinutes < 5) throw new Error("Extra-time periods must be 5 to 45 minutes when enabled, otherwise zero.");
  return { id: `${format}-ifab-${FOOTBALL_RULES_VERSION}`, version: FOOTBALL_RULES_VERSION, source: FOOTBALL_RULES_SOURCE, format, playersPerSide, minimumPlayers, periodMinutes, periods, maxBench, maxSubstitutions, substitutionOpportunities, extraTime, extraTimePeriodMinutes, shootout: options.shootout ?? false };
}

export function maximumFootballMinutes(rules: FootballRules) {
  return rules.periodMinutes * rules.periods + (rules.extraTime && rules.periods === 2 ? 2 * (rules.extraTimePeriodMinutes ?? 15) : 0);
}

export function periodBounds(rules: FootballRules, period: string): [number, number] {
  const regular = rules.periodMinutes * rules.periods;
  if (rules.periods === 4 && /^period_[1-4]$/.test(period)) { const index = Number(period.slice(-1)) - 1; if (index >= rules.periods) throw new Error("This period is not configured."); return [index * rules.periodMinutes, (index + 1) * rules.periodMinutes]; }
  if (period === "first_half") return [0, rules.periodMinutes];
  if (period === "second_half") return [rules.periodMinutes, regular];
  if (period === "extra_first_half" && rules.extraTime && rules.periods === 2) return [regular, regular + (rules.extraTimePeriodMinutes ?? 15)];
  if (period === "extra_second_half" && rules.extraTime && rules.periods === 2) return [regular + (rules.extraTimePeriodMinutes ?? 15), maximumFootballMinutes(rules)];
  if (period === "shootout" && rules.shootout) return [regular, Number.MAX_SAFE_INTEGER];
  throw new Error("This period is not available under the configured match rules.");
}
