export type FootballScoutPriority = "recoveries" | "duels" | "interceptions" | "tackles" | "passing" | "saves";
export type FootballScoutCandidate = {
  playerId: string;
  name: string;
  position: string | null;
  appearances: number;
  minutes: number;
  recoveries: number;
  duels: number;
  duelsWon: number;
  interceptions: number;
  tackles: number;
  tacklesWon: number;
  passes: number;
  completedPasses: number;
  saves: number;
};

export function parseFootballScoutRequest(query: string) {
  const normalized = query.toLowerCase().replace(/[^a-z0-9%+ ]/g, " ").replace(/\s+/g, " ").trim();
  const wantsDefensiveMidfielder = /\b(dm|cdm|defensive midfielder)\b/.test(normalized);
  const position = wantsDefensiveMidfielder ? "CDM" : /\b(centre back|center back|cb)\b/.test(normalized) ? "CB" : /\b(goalkeeper|keeper|gk)\b/.test(normalized) ? "GK" : null;
  const priorities: FootballScoutPriority[] = [];
  if (/recover(y|ies)|regain possession/.test(normalized)) priorities.push("recoveries");
  if (/duel/.test(normalized)) priorities.push("duels");
  if (/interception/.test(normalized)) priorities.push("interceptions");
  if (/tackle/.test(normalized)) priorities.push("tackles");
  if (/pass(ing)?|distribution/.test(normalized)) priorities.push("passing");
  if (/save/.test(normalized)) priorities.push("saves");
  if (wantsDefensiveMidfielder && priorities.length === 0) priorities.push("recoveries", "duels", "interceptions");
  if (position === "GK" && priorities.length === 0) priorities.push("saves");
  return { position, priorities: [...new Set(priorities)] };
}

const metricValue = (player: FootballScoutCandidate, priority: FootballScoutPriority): number | null => {
  if (priority === "recoveries") return player.minutes >= 90 ? player.recoveries * 90 / player.minutes : null;
  if (priority === "interceptions") return player.minutes >= 90 ? player.interceptions * 90 / player.minutes : null;
  if (priority === "duels") return player.duels >= 5 ? player.duelsWon / player.duels * 100 : null;
  if (priority === "tackles") return player.tackles >= 5 ? player.tacklesWon / player.tackles * 100 : null;
  if (priority === "passing") return player.passes >= 10 ? player.completedPasses / player.passes * 100 : null;
  return player.appearances > 0 ? player.saves : null;
};

const labels: Record<FootballScoutPriority, string> = {
  recoveries: "ball recoveries per 90",
  duels: "duel win rate",
  interceptions: "interceptions per 90",
  tackles: "tackle success rate",
  passing: "pass completion rate",
  saves: "recorded saves per match",
};

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function rankFootballScoutCandidates(candidates: FootballScoutCandidate[], query: string) {
  const criteria = parseFootballScoutRequest(query);
  const requestedPosition = criteria.position;
  const inRole = requestedPosition ? candidates.filter((candidate) => candidate.position?.toUpperCase() === requestedPosition) : candidates;
  const eligible = inRole.filter((candidate) => candidate.appearances >= 1 && candidate.minutes >= 1);
  const priorities = criteria.priorities.length ? criteria.priorities : ["recoveries", "duels"] as FootballScoutPriority[];
  const values = new Map(eligible.map((candidate) => [candidate.playerId, Object.fromEntries(priorities.map((priority) => [priority, metricValue(candidate, priority)])) as Partial<Record<FootballScoutPriority, number | null>>]));
  const medians = Object.fromEntries(priorities.map((priority) => [priority, median(eligible.map((candidate) => values.get(candidate.playerId)?.[priority]).filter((value): value is number => value !== null && value !== undefined))])) as Partial<Record<FootballScoutPriority, number | null>>;
  const ranked = eligible.map((candidate) => {
    const evidence = priorities.map((priority) => ({ key: priority, label: labels[priority], value: values.get(candidate.playerId)?.[priority] ?? null, median: medians[priority] ?? null }));
    const available = evidence.filter((item) => item.value !== null && item.median !== null);
    const percentiles = available.map((item) => {
      const cohort = eligible.map((row) => values.get(row.playerId)?.[item.key]).filter((value): value is number => value !== null && value !== undefined);
      return cohort.length <= 1 ? 50 : (cohort.filter((value) => value < item.value!).length + cohort.filter((value) => value === item.value).length / 2) / cohort.length * 100;
    });
    const unit = (key: FootballScoutPriority) => key === "recoveries" || key === "interceptions" ? " / 90" : key === "saves" ? " / match" : "%";
    const strengths = evidence.filter((item) => item.value !== null && item.median !== null && item.value > item.median).map((item) => `${item.label}: ${item.value!.toFixed(1)}${unit(item.key)} vs peer median ${item.median!.toFixed(1)}${unit(item.key)}`);
    const developmentAreas = evidence.filter((item) => item.value !== null && item.median !== null && item.value < item.median && (item.key !== "duels" || candidate.duels >= 5) && (item.key !== "tackles" || candidate.tackles >= 5)).map((item) => `${item.label}: ${item.value!.toFixed(1)}${unit(item.key)} vs peer median ${item.median!.toFixed(1)}${unit(item.key)}`);
    return { ...candidate, rankScore: percentiles.length ? percentiles.reduce((sum, score) => sum + score, 0) / percentiles.length : null, evidence, strengths, developmentAreas };
  }).sort((a, b) => (b.rankScore ?? -1) - (a.rankScore ?? -1) || a.name.localeCompare(b.name));
  return {
    criteria: { position: requestedPosition, priorities, explanation: requestedPosition ? `Filtered to recorded ${requestedPosition} position. Ranked by ${priorities.map((priority) => labels[priority]).join(" and ")}.` : `Ranked by ${priorities.map((priority) => labels[priority]).join(" and ")}.` },
    candidates: ranked,
    excludedForInsufficientData: inRole.length - eligible.length,
    noComparableData: ranked.every((candidate) => candidate.rankScore === null),
    thresholds: { minimumAppearances: 1, minimumMinutesForPer90: 90, minimumDuelsForRate: 5, minimumTacklesForRate: 5, minimumPassesForRate: 10 },
  };
}
