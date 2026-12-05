import type { Sport } from "../../sports.ts";
import type { TeamMembership, Player, Team } from "../../types";

export function isEligibleForTeam(player: Pick<Player, "academyId" | "active" | "age" | "sports" | "sport">, team: Pick<Team, "academyId" | "active" | "ageCategory" | "sport">, academyId: string) {
  return player.academyId === academyId && team.academyId === academyId && player.active && team.active && (player.sports ?? [player.sport]).includes(team.sport as Sport) && isAgeEligibleForTeam(player.age, team.ageCategory);
}

export function isAgeEligibleForTeam(age: number, ageCategory: string) {
  if (!Number.isInteger(age) || age < 0 || age > 120) return false;
  const match = ageCategory.trim().match(/^(?:u\s*[- ]?\s*|under\s+)(\d{1,3})$/i);
  if (!match) return true; // Custom academy categories are descriptive and remain configurable.
  const upperBound = Number(match[1]);
  return upperBound >= 5 && upperBound <= 120 && age < upperBound;
}

export function activeTeamMember(memberships: TeamMembership[], teamId: string, academyId: string, playerId: string) {
  return memberships.some((entry) => entry.teamId === teamId && entry.academyId === academyId && entry.playerId === playerId && !entry.leftAt);
}

export function validJerseyNumber(value: unknown): value is number | undefined {
  return value === undefined || Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 999;
}
