import { CRICKET_BATTING_HANDS, CRICKET_BATTING_PREFERENCES, CRICKET_BOWLING_ARMS, CRICKET_BOWLING_STYLES, CRICKET_FORMATS, CRICKET_ROLES, FOOTBALL_FEET, FOOTBALL_FORMATS, FOOTBALL_POSITIONS, isOneOf } from "../sports.ts";
import type { CricketPlayerProfile, FootballPlayerProfile } from "../types";

export type ProfileValidation<T> = { ok: true; value: T } | { ok: false; error: string };
const unique = <T,>(values: T[]) => new Set(values).size === values.length;
const optionalInt = (value: unknown, min: number, max: number) => value === undefined || value === null || value === "" || (typeof value === "number" || typeof value === "string" && value.trim() !== "") && Number.isInteger(Number(value)) && Number(value) >= min && Number(value) <= max;

export function validateCricketProfile(input: Record<string, unknown>, context: { id: string; academyId: string; playerId: string; createdAt?: string; updatedAt?: string }): ProfileValidation<CricketPlayerProfile> {
  const primaryRole = input.primaryRole;
  const secondaryRoles = Array.isArray(input.secondaryRoles) ? input.secondaryRoles : [];
  const battingPreferences = Array.isArray(input.battingPreferences) ? input.battingPreferences : [];
  const preferredFormats = Array.isArray(input.preferredFormats) ? input.preferredFormats : [];
  if (!isOneOf(CRICKET_ROLES, primaryRole) || secondaryRoles.some((v) => !isOneOf(CRICKET_ROLES, v)) || !unique(secondaryRoles as string[]) || secondaryRoles.includes(primaryRole)) return { ok: false, error: "Choose valid, distinct Cricket roles." };
  if (!isOneOf(CRICKET_BATTING_HANDS, input.battingHand) || !isOneOf(CRICKET_BOWLING_ARMS, input.bowlingArm)) return { ok: false, error: "Choose valid batting hand and bowling arm values." };
  if (battingPreferences.some((v) => !isOneOf(CRICKET_BATTING_PREFERENCES, v)) || !unique(battingPreferences as string[])) return { ok: false, error: "Choose valid, non-duplicated batting order preferences." };
  if (preferredFormats.some((v) => !isOneOf(CRICKET_FORMATS, v)) || !unique(preferredFormats as string[])) return { ok: false, error: "Choose valid, non-duplicated Cricket formats." };
  const bowls = primaryRole === "bowler" || primaryRole === "all_rounder" || secondaryRoles.includes("bowler") || secondaryRoles.includes("all_rounder");
  const style = input.bowlingStyle;
  if (bowls && !isOneOf(CRICKET_BOWLING_STYLES, style)) return { ok: false, error: "Select a bowling style for a bowling role." };
  if (!bowls && style !== undefined && style !== "" && !isOneOf(CRICKET_BOWLING_STYLES, style)) return { ok: false, error: "Choose a valid bowling style." };
  if (!bowls && style !== undefined && style !== "" && style !== "not_applicable") return { ok: false, error: "Bowling style is only used for bowling roles." };
  if (bowls && input.bowlingArm === "not_applicable") return { ok: false, error: "A bowling role must record a bowling arm or mark it unknown." };
  if (typeof input.wicketkeeper !== "boolean" || !optionalInt(input.jerseyNumber, 1, 999) || !optionalInt(input.experienceYears, 0, 80)) return { ok: false, error: "Wicketkeeping capability must be explicit; jersey number and experience must be valid." };
  return { ok: true, value: { ...context, primaryRole, secondaryRoles: secondaryRoles as CricketPlayerProfile["secondaryRoles"], battingHand: input.battingHand, battingPreferences: battingPreferences as CricketPlayerProfile["battingPreferences"], bowlingArm: input.bowlingArm, bowlingStyle: typeof style === "string" && style ? style : undefined, wicketkeeper: input.wicketkeeper, preferredFormats: preferredFormats as CricketPlayerProfile["preferredFormats"], jerseyNumber: input.jerseyNumber === "" ? undefined : Number(input.jerseyNumber), experienceYears: input.experienceYears === "" ? undefined : Number(input.experienceYears), legacyPosition: typeof input.legacyPosition === "string" ? input.legacyPosition.slice(0, 80) : undefined, createdAt: context.createdAt ?? new Date().toISOString(), updatedAt: context.updatedAt ?? new Date().toISOString() } };
}

export function validateFootballProfile(input: Record<string, unknown>, context: { id: string; academyId: string; playerId: string; createdAt?: string; updatedAt?: string }): ProfileValidation<FootballPlayerProfile> {
  const secondaryPositions = Array.isArray(input.secondaryPositions) ? input.secondaryPositions : [];
  const preferredFormats = Array.isArray(input.preferredFormats) ? input.preferredFormats : [];
  if (!isOneOf(FOOTBALL_POSITIONS, input.primaryPosition) || secondaryPositions.some((v) => !isOneOf(FOOTBALL_POSITIONS, v)) || !unique(secondaryPositions as string[]) || secondaryPositions.includes(input.primaryPosition)) return { ok: false, error: "Choose valid, distinct Football positions." };
  if (!isOneOf(FOOTBALL_FEET, input.preferredFoot) || preferredFormats.some((v) => !isOneOf(FOOTBALL_FORMATS, v)) || !unique(preferredFormats as string[])) return { ok: false, error: "Choose a valid preferred foot and unique Football formats." };
  if (typeof input.goalkeeper !== "boolean" || !optionalInt(input.jerseyNumber, 1, 999) || !optionalInt(input.experienceYears, 0, 80)) return { ok: false, error: "Goalkeeping capability must be explicit; jersey number and experience must be valid." };
  if (input.primaryPosition === "GK" && !input.goalkeeper) return { ok: false, error: "A goalkeeper position requires goalkeeping capability." };
  return { ok: true, value: { ...context, primaryPosition: input.primaryPosition, secondaryPositions: secondaryPositions as FootballPlayerProfile["secondaryPositions"], preferredFoot: input.preferredFoot, goalkeeper: input.goalkeeper, jerseyNumber: input.jerseyNumber === "" ? undefined : Number(input.jerseyNumber), preferredFormats: preferredFormats as FootballPlayerProfile["preferredFormats"], experienceYears: input.experienceYears === "" ? undefined : Number(input.experienceYears), legacyPosition: typeof input.legacyPosition === "string" ? input.legacyPosition.slice(0, 80) : undefined, createdAt: context.createdAt ?? new Date().toISOString(), updatedAt: context.updatedAt ?? new Date().toISOString() } };
}
