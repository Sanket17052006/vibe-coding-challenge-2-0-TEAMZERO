import type { Match } from "../../types.ts";
import type { Sport } from "../../sports.ts";
import { cricketPlayerMetrics } from "../cricket/metrics.ts";
import { footballPlayerMetrics } from "../football/metrics.ts";

export function squadPerformance(sport: Sport, playerId: string, position: string, matches: Match[]) {
  const completed = matches.filter(match => match.status === "played");
  if (sport === "Cricket") {
    const c = cricketPlayerMetrics(completed, { playerId });
    const batted = c.batting.innings > 0;
    const bowled = Boolean(c.bowling.legalBalls.value);
    return {
      metrics: { "Batting runs": batted ? c.batting.runs.value : null, "Batting innings": batted ? c.batting.innings : null,
        "Batting average": c.batting.average.value, "Strike rate": c.batting.strikeRate.value,
        "Fours": batted ? c.batting.fours.value : null, "Sixes": batted ? c.batting.sixes.value : null,
        "Wickets": bowled ? c.bowling.wickets.value : null, "Bowling economy": c.bowling.economy.value,
        "Bowling average": c.bowling.average.value, "Legal balls bowled": bowled ? c.bowling.legalBalls.value : null,
        "Catches": c.fielding.catches.value || null, "Run-outs": c.fielding.runOuts.value || null,
        "Stumpings": c.fielding.stumpings.value || null },
      recent: c.matchScore.recent.map(row => ({ date: row.date, value: row.value, label: "Match score" })),
    };
  }
  const f = footballPlayerMetrics(completed, { playerId });
  const detailed = f.provenance.eventMatchIds.length > 0;
  const defence = /back|defend|midfield|^(CB|LB|RB|DM|CDM|CM|LWB|RWB)$/i.test(position);
  const keeper = /keeper|^GK$/i.test(position);
  return {
    metrics: { "Minutes": detailed ? f.minutes.value : null, "Pass accuracy (%)": f.passing.accuracy.value,
      ...(keeper ? { "Saves": detailed ? f.goalkeeping.saves : null }
        : defence ? { "Tackles won": detailed ? f.defending.tacklesWon : null, "Interceptions": detailed ? f.defending.interceptions : null,
          "Recoveries": detailed ? f.defending.recoveries : null }
        : { "Goals": detailed ? f.attack.goals : null, "Assists": detailed ? f.attack.assists : null, "Shots": detailed ? f.attack.shots : null }) },
    recent: f.recent.slice(0, 5).flatMap(row => {
      const value = row.metrics ? keeper ? row.metrics.saves : row.metrics.goals : row.score;
      return typeof value === "number" ? [{ date: row.date, value, label: row.metrics ? keeper ? "Saves" : "Goals" : "Recorded score" }] : [];
    }),
  };
}
