import type { Match } from "../../types.ts";
import { deriveInningsScorecard } from "./scoring.ts";

import { cricketMatchScore, distinctCricketMatches } from "./match-score.ts";
import { enteredCrease } from "./participation.ts";

export type CricketMetricFilter = { playerId: string; format?: string; seasonId?: string; from?: string; to?: string };
export function cricketPlayerMetrics(matches: Match[], filter: CricketMetricFilter) {
  const inPeriod = (match: Match) => (!filter.from || match.date >= filter.from) && (!filter.to || match.date <= filter.to);
  const scoped = distinctCricketMatches(matches.filter(match => match.sport === "Cricket")).filter(match => inPeriod(match) && (!filter.format || (match.cricket?.rules.format ?? match.format) === filter.format) && (!filter.seasonId || match.cricket?.seasonId === filter.seasonId));
  const matchScores = scoped.flatMap(match => {
    const value = cricketMatchScore(match, filter.playerId);
    return value === null ? [] : [{ matchId: match.id, date: match.date, value }];
  }).sort((first, second) => second.date.localeCompare(first.date));
  const matchScore = { average: matchScores.length ? matchScores.reduce((sum, row) => sum + row.value, 0) / matchScores.length : null, scoredMatches: matchScores.length, recent: matchScores.slice(0, 5) };
  const rows = scoped.filter((match) => match.cricket).flatMap((match) => match.cricket!.innings.map((innings) => ({ match, innings, score: deriveInningsScorecard(match.cricket!, innings) })).filter(({ match }) => [...match.cricket!.homeXI, ...match.cricket!.awayXI].some((player) => player.id === filter.playerId)));
  // Coach-entered score sheets predate ball-by-ball Cricket scoring. Keep
  // those saved records visible without treating missing delivery detail as
  // batting averages, strike rates, or innings events.
  const legacy = scoped.filter((match) => match.status === "played" && !match.cricket && match.scores.some((score) => score.playerId === filter.playerId)).flatMap((match) => {
    const score = match.scores.find((entry) => entry.playerId === filter.playerId);
    return score ? [{ matchId: match.id, date: match.date, opponent: match.opponent, score: score.value, rating: score.rating, stats: score.stats ?? {} }] : [];
  }).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  let innings = 0, runs = 0, ballsFaced = 0, outs = 0, fours = 0, sixes = 0, ballsBowled = 0, conceded = 0, wickets = 0, catches = 0, runOuts = 0, stumpings = 0, keeperCatches = 0, keeperStumpings = 0;
  for (const { innings: entry, score } of rows) {
    const bat = entry.battingSide && score.batters[filter.playerId]; const bowl = score.bowlers[filter.playerId];
    if (bat && enteredCrease(entry, filter.playerId)) { innings++; runs += bat.runs; ballsFaced += bat.balls; fours += bat.fours; sixes += bat.sixes; if (bat.out) outs++; }
    if (bowl) { ballsBowled += bowl.legalBalls; conceded += bowl.conceded; wickets += bowl.wickets; }
    const fielding = score.fielders[filter.playerId]; if (fielding) { catches += fielding.catches; runOuts += fielding.runOuts; stumpings += fielding.stumpings; }
    const keeping = score.wicketkeepers[filter.playerId]; if (keeping) { keeperCatches += keeping.catches; keeperStumpings += keeping.stumpings; }
  }
  const metric = (value: number | null, unit: string, denominatorAvailable = true) => ({ value: denominatorAvailable ? value : null, unit, availability: denominatorAvailable ? "available" as const : "insufficient-data" as const, source: "derived" as const, provenance: { recordIds: rows.map(({ match, innings: entry }) => `${match.id}:${entry.id}`), algorithmVersion: "cricket-metrics-v1" } });
  const recent = rows.slice().sort((a, b) => b.match.date.localeCompare(a.match.date)).slice(0, 10).map(({ match, innings: entry, score }) => {
    const bat = score.batters[filter.playerId]; const bowl = score.bowlers[filter.playerId];
    return { matchId: match.id, inningsId: entry.id, date: match.date, opponent: match.opponent, format: match.cricket!.rules.format, innings: `${score.total}/${score.wickets}`, batting: bat && enteredCrease(entry, filter.playerId) ? { runs: bat.runs, balls: bat.balls, fours: bat.fours, sixes: bat.sixes, dismissal: bat.dismissal ?? "not out" } : null, bowling: bowl ? { overs: bowl.overs, conceded: bowl.conceded, wickets: bowl.wickets } : null };
  });
  return { playerId: filter.playerId, filters: filter, matchScore, batting: { innings, runs: metric(runs, "runs"), average: metric(outs ? runs / outs : null, "runs per dismissal", outs > 0), strikeRate: metric(ballsFaced ? runs * 100 / ballsFaced : null, "runs per 100 legal balls faced", ballsFaced > 0), ballsFaced: metric(ballsFaced, "legal balls"), fours: metric(fours, "boundaries"), sixes: metric(sixes, "boundaries"), notOuts: metric(innings - outs, "innings") }, bowling: { wickets: metric(wickets, "wickets"), average: metric(wickets ? conceded / wickets : null, "runs per wicket", wickets > 0), economy: metric(ballsBowled ? conceded * 6 / ballsBowled : null, "runs per 6 legal balls", ballsBowled > 0), strikeRate: metric(wickets ? ballsBowled / wickets : null, "legal balls per wicket", wickets > 0), legalBalls: metric(ballsBowled, "legal balls"), runsConceded: metric(conceded, "runs") }, fielding: { catches: metric(catches, "catches"), runOuts: metric(runOuts, "run outs"), stumpings: metric(stumpings, "stumpings") }, wicketkeeping: { catches: metric(keeperCatches, "catches"), stumpings: metric(keeperStumpings, "stumpings") }, recent, legacy };
}
