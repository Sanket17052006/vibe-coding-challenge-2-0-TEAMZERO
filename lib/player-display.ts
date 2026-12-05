import { isSupportedSport, SPORTS, type Sport } from "./sports.ts";

type PlayerSearchRecord = {
  id: string;
  name: string;
  sport: Sport;
  sports?: Sport[];
  position?: string;
  status?: "Ready" | "Developing";
  sportStats?: { sport: Sport; attendance: number; matches: number; status: "Ready" | "Developing" }[];
};

export function getPlayerSports(player: { sport: unknown; sports?: unknown }): Sport[] {
  const declared = Array.isArray(player.sports) ? player.sports.filter(isSupportedSport) : [];
  if (declared.length) return [...new Set(declared)];
  return isSupportedSport(player.sport) ? [player.sport] : [];
}

const specialtyLabels: Record<string, string> = {
  gk: "GK",
  cb: "CB",
  lb: "LB",
  rb: "RB",
  lwb: "LWB",
  rwb: "RWB",
  cdm: "CDM",
  cm: "CM",
  cam: "CAM",
  lm: "LM",
  rm: "RM",
  lw: "LW",
  rw: "RW",
  cf: "CF",
  st: "ST",
  all_rounder: "All-rounder",
  fast_bowler: "Fast bowler",
  spin_bowler: "Spin bowler",
  fast_medium: "Fast-medium",
  medium_fast: "Medium-fast",
  medium_pace: "Medium pace",
  off_spin: "Off spin",
  leg_spin: "Leg spin",
  left_arm_orthodox: "Left-arm orthodox",
  left_arm_wrist_spin: "Left-arm wrist spin",
  not_applicable: "Not applicable",
  top_order: "Top order",
  middle_order: "Middle order",
  lower_order: "Lower order",
};

export function normalizePlayerSearchText(value: string): string {
  return value.toLowerCase().replace(/[_-]+/g, " ").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

export function formatPlayerSpecialty(value?: string): string {
  if (!value) return "";
  const normalized = value.trim().toLowerCase().replace(/[ -]+/g, "_");
  return specialtyLabels[normalized] ?? value.replace(/[_-]+/g, " ").trim().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function matchesPlayerQuery(player: PlayerSearchRecord, query: string, scopeSport?: Sport): boolean {
  const normalizedQuery = normalizePlayerSearchText(query);
  if (!normalizedQuery) return true;
  const sports = getPlayerSports(player);
  const sport = SPORTS.find((item) => normalizedQuery.includes(normalizePlayerSearchText(item)));
  if (sport && scopeSport && sport !== scopeSport) return false;
  if (sport && !sports.includes(sport)) return false;

  const relevantSport = sport ?? scopeSport;
  const sportStats = (player.sportStats ?? []).filter((stat) => !relevantSport || stat.sport === relevantSport);
  const attendance = normalizedQuery.match(/(\d+)\s*%/);
  if (attendance && !sportStats.some((stat) => stat.attendance >= Number(attendance[1]))) return false;
  const matches = normalizedQuery.match(/(\d+)\+?\s*matches?/);
  if (matches && !sportStats.some((stat) => stat.matches >= Number(matches[1]))) return false;

  const wantsDeveloping = /not ready|developing|needs work/.test(normalizedQuery);
  const wantsReady = /\bready\b/.test(normalizedQuery) && !wantsDeveloping;
  const relevantStatuses = sportStats.map((stat) => stat.status);
  const status = relevantStatuses.length ? relevantStatuses : player.sportStats?.length ? [] : player.status ? [player.status] : [];
  if (wantsDeveloping && !status.includes("Developing")) return false;
  if (wantsReady && !status.includes("Ready")) return false;

  const remainder = normalizedQuery
    .replace(/\b(players?|with|at least|more than|over|and|attendance|matches?|ready|not|developing|needs work|highest|most|best|show|find|search|for|above)\b/g, " ")
    .replace(/\d+\s*%?/g, " ")
    .replace(/\b(cricket|football)\b/g, " ")
    .replace(/\s+/g, " ").trim();
  if (!remainder) return true;
  const searchable = normalizePlayerSearchText(`${player.name} ${player.id} ${sports.join(" ")} ${formatPlayerSpecialty(player.position)}`);
  return searchable.includes(remainder);
}
