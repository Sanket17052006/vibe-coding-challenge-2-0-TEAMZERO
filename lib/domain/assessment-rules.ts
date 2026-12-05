import type { Sport } from "../sports.ts";
/** Academy observation rubric, not a medical test or a population ranking. */
export const ASSESSMENT_RULES_VERSION = "academy-observation-v1";
const common = [
  { id: "decision_making", label: "Decision making", category: "tactical", unit: "coach scale 1–5", min: 1, max: 5 },
  { id: "communication", label: "Communication", category: "coach_feedback", unit: "coach scale 1–5", min: 1, max: 5 },
];
export const ASSESSMENT_DICTIONARY = {
  Cricket: [
    { id: "batting_control", label: "Batting control", category: "technical", unit: "coach scale 1–5", min: 1, max: 5 },
    { id: "bowling_control", label: "Bowling control", category: "technical", unit: "coach scale 1–5", min: 1, max: 5 },
    { id: "catching", label: "Catching", category: "technical", unit: "percent successful", min: 0, max: 100 },
    { id: "keeper_technique", label: "Wicketkeeping technique", category: "technical", unit: "coach scale 1–5", min: 1, max: 5 }, ...common,
  ],
  Football: [
    { id: "ball_control", label: "Ball control", category: "technical", unit: "coach scale 1–5", min: 1, max: 5 },
    { id: "passing_drill", label: "Passing drill", category: "technical", unit: "percent successful", min: 0, max: 100 },
    { id: "defensive_positioning", label: "Defensive positioning", category: "tactical", unit: "coach scale 1–5", min: 1, max: 5 },
    { id: "keeper_handling", label: "Goalkeeper handling", category: "technical", unit: "coach scale 1–5", min: 1, max: 5 }, ...common,
  ],
} as const;
export function assessmentTemplate(sport: Sport, role: string, age: number) {
  const roleMetrics = sport === "Cricket" ? role === "bowler" ? ["bowling_control", "catching"] : role === "wicketkeeper" ? ["keeper_technique", "batting_control"] : role === "all_rounder" ? ["batting_control", "bowling_control"] : ["batting_control", "catching"] : role === "GK" ? ["keeper_handling", "communication"] : ["ball_control", "passing_drill", "defensive_positioning"];
  return { version: ASSESSMENT_RULES_VERSION, ageBand: age < 13 ? "under_13" : age < 18 ? "under_18" : "adult", purpose: age < 13 ? "Coach-led foundational skill review" : age < 18 ? "Coach-led development with youth privacy restrictions" : "Role-specific observed development", metrics: ASSESSMENT_DICTIONARY[sport].filter((m) => roleMetrics.includes(m.id) || m.id === "decision_making") };
}
