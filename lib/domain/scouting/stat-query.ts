import type { Match, Player, Session } from "../../types.ts";
import { trialPool } from "./trial-squad.ts";
import { distinctCricketMatches } from "../cricket/match-score.ts";
import { isReadyForSport } from "../../readiness.ts";
import { cricketPlayerMetrics } from "../cricket/metrics.ts";
import { footballPlayerMetrics } from "../football/metrics.ts";

export class StatQueryError extends Error {}

type Sport = "Cricket" | "Football";
type Metric = "recoveries" | "duels" | "averageMatchScore" | "ballsFaced" | "coachScore" | "runs" | "strikeRate" | "battingAverage" | "wickets" | "economy" | "goals" | "assists" | "minutes" | "passingAccuracy" | "tackles" | "interceptions" | "saves" | "appearances" | "attendance";
const names: Record<Metric, string> = { recoveries: "ball recoveries", duels: "duels won", averageMatchScore: "average recorded match score", ballsFaced:"balls faced", coachScore: "coach-entered player score", runs: "career runs", strikeRate: "batting strike rate", battingAverage: "batting average", wickets: "wickets", economy: "bowling economy", goals: "goals", assists: "assists", minutes: "minutes played", passingAccuracy: "passing accuracy", tackles: "successful tackles", interceptions: "interceptions", saves: "saves", appearances: "appearances", attendance: "attendance" };
const patterns: [Metric, RegExp][] = [["averageMatchScore",/average (?:match|player) score/],["recoveries",/recover(?:y|ies)/],["duels",/duels?/],["coachScore",/coach[ -](?:entered|recorded) (?:player )?(?:score|runs|goals)/],["ballsFaced",/balls faced/],["strikeRate",/strike rate/],["battingAverage",/batting average/],["passingAccuracy",/passing accuracy/],["economy",/economy/],["wickets",/wickets?/],["goals",/goals?/],["assists",/assists?/],["minutes",/minutes?/],["tackles",/tackles?/],["interceptions",/interceptions?/],["saves",/saves?/],["appearances",/\b(?:appearances?|matches(?: played)?)\b/],["attendance",/attendance/],["runs",/runs?/]];
const cricketMetrics = new Set<Metric>(["ballsFaced","runs","strikeRate","battingAverage","wickets","economy"]);
const footballMetrics = new Set<Metric>(["goals","assists","minutes","passingAccuracy","tackles","interceptions","saves","recoveries","duels"]);
export function parseStatQuery(input: string) {
  const numbers: Record<string, string> = { one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10" };
  const q = input.toLowerCase().trim().replace(/\b(?:one|two|three|four|five|six|seven|eight|nine|ten)\b(?!-day| day)/g, word => numbers[word])
    .replace(/greater than/g, "more than").replace(/\bmaximum\b/g, "at most");
  const sport: Sport | null = /\b(?:cricket|batters?|batsmen|batsman|bowlers?|innings|all.rounders?)\b/.test(q) ? "Cricket" : /football|soccer|midfielder|defender|forward|goalkeeper/.test(q) ? "Football" : null;
  const findMetric = (part: string) => patterns.find(([, pattern]) => pattern.test(part))?.[0];
  const top = Math.min(50, Math.max(1, Number(q.match(/(?:top|bottom)\s+(\d+)/)?.[1] ?? 10)));
  const lower = q.match(/(?:at least|minimum|more than|above|over)\s+(\d+(?:\.\d+)?)/);
  const upper = q.match(/(?:at most|less than|below|under)\s+(\d+(?:\.\d+)?)/);
  const qualifiedRanking = q.match(/\b(?:by|highest|lowest|most|fewest|ranked by)\s+(.+?)\s+with\s+(.+)/);
  const conditionsText = qualifiedRanking && findMetric(qualifiedRanking[1]) ? "with " + qualifiedRanking[2] : q;
  const groups = conditionsText.replace(/between\s+(\d+(?:\.\d+)?)\s+and\s+(\d+(?:\.\d+)?)/g, "between $1 ~ $2").split(/\s+or\s+/);
  const unsupported: string[] = [];
  const conditionGroups = groups.map(group => group.split(/\s+and\s+/).flatMap(part => {
    const field = findMetric(part);
    const range = part.match(/between\s+(\d+(?:\.\d+)?)\s+~\s+(\d+(?:\.\d+)?)/);
    const min = part.match(/(at least|minimum|more than|above|over)\s+(\d+(?:\.\d+)?)/);
    const max = part.match(/(at most|less than|below|under)\s+(\d+(?:\.\d+)?)/);
    const equal = part.match(/(?:exactly|equal to)\s+(\d+(?:\.\d+)?)/);
    const implicit = !range && !min && !max && !equal ? part.match(/(?:\bwith\s+|^)(\d+(?:\.\d+)?)\s+(?!20\d{2}-)[a-z]/) : null;
    if (!range && !min && !max && !equal && !implicit) return [];
    if (!field) { unsupported.push(part.replace(" ~ ", " and ")); return []; }
    return [{ metric: field, minimum: range ? Number(range[1]) : min ? Number(min[2]) : null, maximum: range ? Number(range[2]) : max ? Number(max[2]) : null, strictMinimum: !!min && /more than|above|over/.test(min[1]), strictMaximum: !!max && /less than|below|under/.test(max[1]), exact: equal ? Number(equal[1]) : implicit ? Number(implicit[1]) : null }];
  }));
  const conditions = conditionGroups.flat();
  const ranking = q.match(/\bby ([^,]+?)(?:\s+with\b|\s+in\b|$)/)?.[1] ?? q.match(/\b(?:highest|lowest|most|fewest)\s+(.+?)(?:\s+with\b|$)/)?.[1];
  const metric = (ranking && findMetric(ranking)) || conditions[0]?.metric || findMetric(q) || (/best bowlers/.test(q) ? "wickets" : /highest.scoring/.test(q) ? sport === "Football" ? "goals" : "runs" : "appearances");
  if (groups.length > 1 && conditionGroups.some(group => !group.length) && !q.startsWith("compare ")) unsupported.push("Every OR branch needs a statistical condition.");
  const exact = q.match(/(?:exactly|equal to)\s+(\d+(?:\.\d+)?)/);
  const season = /\b(?:this|current) season\b/.test(q) ? String(new Date().getFullYear()) : q.match(/\b(20\d{2})(?![\d-])\b/)?.[0] ?? null;
  const from=q.match(/(?:from|since)\s+(20\d{2}-\d{2}-\d{2})/)?.[1] ?? null;
  const to=q.match(/(?:to|until|before)\s+(20\d{2}-\d{2}-\d{2})/)?.[1] ?? null;
  const format = q.match(/\b(t10|t20|one.day|11v11|9v9|7v7|5v5)\b/)?.[0].replace(/one.day/,"one_day").replace(/^t(10|20)$/,"T$1") ?? null;
  const position = /goalkeeper|\bgk\b/.test(q) ? "GK" : /defensive midfielder|\bcdm\b|\bdm\b/.test(q) ? "CDM" : /defender|centre.back|center.back|\bcb\b/.test(q) ? "CB" : /forward|striker/.test(q) ? "ST" : /midfielder/.test(q) ? "MID" : null;
  return { conditions, conditionGroups, unsupported, sport, metric, metricName:names[metric], minimum:lower?Number(lower[1]):null, strictMinimum:/^(more than|above|over)/.test(lower?.[0]??""), maximum:upper?Number(upper[1]):null, strictMaximum:/^(less than|below|under)/.test(upper?.[0]??""), exact:exact?Number(exact[1]):null, top, descending:!q.includes("bottom")&&!q.includes("lowest")&&!q.includes("fewest"), season, format, from, to, position, ready:/\bready\b/.test(q), query:input.trim() };
}
export function runStatQuery(input:{query:string;players:Player[];matches:Match[];sessions:Session[];sports:Sport[];readyPlayerSports?:string[]}) {
  const parsed=parseStatQuery(input.query);
  if (parsed.unsupported.length) throw new StatQueryError("Unsupported statistical condition: " + parsed.unsupported.join(", "));
  const readyPlayerSports = input.readyPlayerSports ? new Set(input.readyPlayerSports) : null;
  if((parsed.from&&Number.isNaN(Date.parse(parsed.from)))||(parsed.to&&Number.isNaN(Date.parse(parsed.to)))||(parsed.from&&parsed.to&&parsed.from>parsed.to)) throw new StatQueryError("Use valid YYYY-MM-DD dates with the start before the end.");
  const conditionSports = new Set(parsed.conditions.flatMap(({metric}) => cricketMetrics.has(metric) ? ["Cricket"] : footballMetrics.has(metric) ? ["Football"] : []));
  const sport=parsed.sport ?? (parsed.metric==="coachScore"?null:cricketMetrics.has(parsed.metric)?"Cricket":footballMetrics.has(parsed.metric)?"Football":null);
  if (conditionSports.size > 1 || (sport && conditionSports.size && !conditionSports.has(sport))) throw new StatQueryError("Use conditions from one sport per query.");
  const inRange=(date:string)=>(!parsed.season||date.startsWith(parsed.season))&&(!parsed.from||date>=parsed.from)&&(!parsed.to||date<=parsed.to);
  const played = input.matches.filter(match => match.status === "played" && inRange(match.date));
  const matchingMatches = [...distinctCricketMatches(played.filter(match => match.sport === "Cricket")), ...new Map(played.filter(match => match.sport === "Football").map(match => [match.id, match])).values()];
  const matchesPosition=(position:string|null)=>!parsed.position?true:parsed.position==="MID"?/CM|CAM|CDM|midfield/i.test(position??""):new RegExp(`\\b${parsed.position}\\b`,"i").test(position??"");
  const comparison = parsed.query.match(/^compare\s+(.+?)\s+(?:and|with|vs\.?)\s+(.+)$/i);
  const compared = comparison?.slice(1).map(name => {
    const key = name.replace(/\s+in\s+(?:cricket|football|soccer).*$/i, "").trim().toLowerCase();
    const matches = input.players.filter(player => player.name.toLowerCase() === key && (!sport || (player.sports ?? [player.sport]).includes(sport)) && (!readyPlayerSports || input.sports.some(candidate => readyPlayerSports.has(`${player.id}:${candidate}`))));
    if (matches.length !== 1) throw new StatQueryError(matches.length ? "Several players match that name. Use a more specific sport or player query." : "No accessible player matches one of those names.");
    return matches[0].id;
  });
  const rows=input.players.filter(p=>p.active&&(!compared||compared.includes(p.id))&&(!sport||(p.sports??[p.sport]).includes(sport))&&matchesPosition(p.position??null)).flatMap(player=>{
    const sports=(sport?input.sports.filter(candidate=>candidate===sport):input.sports).filter(s=>(player.sports??[player.sport]).includes(s)&&(!readyPlayerSports||readyPlayerSports.has(`${player.id}:${s}`)));
    return sports.map(s=>{
      const filter={playerId:player.id,format:parsed.format??undefined,from:parsed.from??undefined,to:parsed.to??undefined};
      const c=s==="Cricket"?cricketPlayerMetrics(matchingMatches,filter):null;
      const f=s==="Football"?footballPlayerMetrics(matchingMatches,filter):null;
      const attendanceRows=input.sessions.filter(x=>x.sport===s&&x.status==="closed"&&inRange(x.date)&&x.playerIds.includes(player.id));
      const attendance=attendanceRows.length?attendanceRows.filter(x=>x.attendance.some(a=>a.playerId===player.id&&a.status==="Present")).length/attendanceRows.length*100:null;
      const appearances=s==="Cricket"?matchingMatches.filter(m=>m.sport===s&&(!filter.format||(m.cricket?.rules.format ?? m.format)===filter.format)&&(m.cricket?.homeXI.some(p=>p.id===player.id)||m.scores.some(score=>score.playerId===player.id))).length:f?.appearances??0;
      const eventFootball = Boolean(f?.provenance.eventMatchIds.length);
      const scoreMatches = matchingMatches.filter(match => !filter.format || (match.cricket?.rules.format ?? match.football?.rules.format ?? match.format) === filter.format);
      const averageMatchScore = (parsed.metric === "averageMatchScore" || parsed.conditions.some(condition => condition.metric === "averageMatchScore"))
        ? trialPool({ players: [player], sessions: [], matches: scoreMatches }, { academyId: player.academyId, sport: s })[0]?.score.average ?? null : null;
      const values:Record<Metric,number|null>={averageMatchScore,recoveries:eventFootball?f!.defending.recoveries:null,duels:eventFootball?f!.defending.duelsWon:null,coachScore:s==="Cricket"?c?.legacy.reduce((sum,row)=>sum+row.score,0)??null:f?.legacyScore.value??null,ballsFaced:c?.batting.ballsFaced.value??null,runs:c?.batting.runs.value??null,strikeRate:c?.batting.strikeRate.value??null,battingAverage:c?.batting.average.value??null,wickets:c?.bowling.wickets.value??null,economy:c?.bowling.economy.value??null,goals:eventFootball?f!.attack.goals:null,assists:eventFootball?f!.attack.assists:null,minutes:eventFootball?f!.minutes.value:null,passingAccuracy:f?.passing.accuracy.value??null,tackles:eventFootball?f!.defending.tacklesWon:null,interceptions:eventFootball?f!.defending.interceptions:null,saves:eventFootball?f!.goalkeeping.saves:null,appearances,attendance};
      const sample=s==="Cricket"?{innings:c?.batting.innings??0,balls:c?.batting.ballsFaced.value??0,legalBalls:c?.bowling.legalBalls.value??0}:{appearances,minutes:f?.minutes.value??0,passes:f?.passing.attempts??0};
      const qualified=parsed.metric==="coachScore"?(s==="Cricket"?(c?.legacy.length??0)>0:(f?.legacyScore.appearances??0)>0):parsed.metric==="strikeRate"?(c?.batting.ballsFaced.value??0)>=30:parsed.metric==="battingAverage"?(c?.batting.innings??0)>=5:parsed.metric==="economy"?(c?.bowling.legalBalls.value??0)>=30:parsed.metric==="passingAccuracy"?(f?.passing.attempts??0)>=30:parsed.metric==="attendance"?attendanceRows.length>=1:appearances>=1;
      const meetsConditions=parsed.conditionGroups.some(group=>group.every(condition=>{
        const value=values[condition.metric];
        return value!==null&&(condition.minimum===null||(condition.strictMinimum?value>condition.minimum:value>=condition.minimum))&&(condition.maximum===null||(condition.strictMaximum?value<condition.maximum:value<=condition.maximum))&&(condition.exact===null||value===condition.exact);
      }));
      const ready=readyPlayerSports!==null||!parsed.ready||isReadyForSport(player,s,input.sessions,input.matches);
      return {meetsConditions,ready,playerId:player.id,name:player.name,sport:s,position:player.position??null,portrait:player.photoDataUrl??null,value:values[parsed.metric],sample,qualified,source:parsed.metric==="coachScore"?"coach-entered match summary":"recorded match events and attendance"};
    });
  }).filter(row=>row.qualified&&row.value!==null&&row.meetsConditions&&row.ready).sort((a,b)=>parsed.descending?(b.value??0)-(a.value??0):(a.value??0)-(b.value??0));
  const appliedConditions = parsed.conditionGroups.map(group => group.flatMap(condition => {
    const label = names[condition.metric];
    return [
      condition.exact === null ? "" : `${label} = ${condition.exact}`,
      condition.minimum === null ? "" : `${label} ${condition.strictMinimum ? ">" : "≥"} ${condition.minimum}`,
      condition.maximum === null ? "" : `${label} ${condition.strictMaximum ? "<" : "≤"} ${condition.maximum}`,
    ].filter(Boolean);
  }).join(" and ")).filter(Boolean).join(" or ");
  return {interpretation:{...parsed,sport,appliedConditions},rows:rows.slice(0,parsed.top),total:rows.length,qualification:"Strike rate: 30 balls; batting average: 5 innings; economy: 30 legal balls; passing accuracy: 30 passes; other match metrics: 1 appearance.",source:parsed.metric==="coachScore"?"coach-entered match summaries":"completed match events and closed session attendance"};
}
