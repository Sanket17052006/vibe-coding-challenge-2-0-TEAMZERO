import type { DevelopmentAssessment, DevelopmentGoal, Match, Player, Session } from "../types.ts";
import { closedSessionsForPlayer, playedMatchesForPlayer, sportStatsForPlayer } from "../readiness.ts";
import { canScoutPlayer } from "../privacy.ts";

export function readinessSnapshot(input: { player: Player; sport: "Cricket" | "Football"; sessions: Session[]; matches: Match[]; assessments: DevelopmentAssessment[]; goals: DevelopmentGoal[] }) {
  const registered = (input.player.sports ?? [input.player.sport]).includes(input.sport);
  const held = closedSessionsForPlayer(input.player, input.sport, input.sessions);
  const played = playedMatchesForPlayer(input.player, input.sport, input.matches);
  const sportStats = sportStatsForPlayer(input.player, input.sessions, input.matches);
  const stat = sportStats.find((entry) => entry.sport === input.sport);
  const observations = input.assessments.filter((row) => row.playerId === input.player.id && row.sport === input.sport);
  const goals = input.goals.filter((row) => row.playerId === input.player.id && row.sport === input.sport);
  const ready = registered && input.player.active && stat?.status === "Ready";
  return {
    sport: input.sport,
    developmentalReadiness: { status: observations.length ? "coach-review" : "insufficient-observations", assessmentCount: observations.length, activeGoals: goals.filter((row) => row.status === "active").length, evidence: observations.map(({ id, category, metric, value, unit, observedAt, sampleSize, visibility }) => ({ id, category, metric, value, unit, observedAt, sampleSize, visibility })) },
    medicalAvailability: { status: "unknown", reason: "Medical availability is not collected or inferred by KhelGrid." },
    scoutingSuitability: { status: !registered ? "not-registered" : !input.player.active ? "inactive" : ready && canScoutPlayer(input.player) ? "eligible" : "not-eligible", criteria: { attendancePercent: held.length ? stat?.attendance ?? 0 : null, closedSessions: held.length, completedMatches: played.length, minimumAttendancePercent: 75, minimumMatches: 2, ageConsentEligible: canScoutPlayer(input.player) } },
  };
}
