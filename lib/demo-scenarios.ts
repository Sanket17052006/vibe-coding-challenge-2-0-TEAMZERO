import type { Match, Player, Store } from "./types.ts";
import type { Sport } from "./sports.ts";
import { validateCricketProfile, validateFootballProfile } from "./validation/sport-profiles.ts";
import { shiftISODate, todayInIndia } from "./date-utils.ts";
import { createCricketRules } from "./domain/cricket/rules.ts";
import { appendCricketDelivery, createCricketMatchState, deriveInningsScorecard, startCricketInnings } from "./domain/cricket/scoring.ts";
import { createFootballRules } from "./domain/football/rules.ts";
import { appendFootballEvent, createFootballMatch, deriveFootballMetrics, finishFootballMatch, startFootballMatch } from "./domain/football/engine.ts";

const demoToday = todayInIndia();
const demoYear = Number(demoToday.slice(0,4));
const historyEnd = Date.parse(demoToday)-86400000;
const historyStart = Date.UTC(demoYear-3,0,8);
const historicDate=(index:number,total:number)=>new Date(historyStart+(historyEnd-historyStart)*index/Math.max(1,total-1)).toISOString().slice(0,10);
const stamp = historicDate(0,1)+"T09:00:00.000Z";
const surnames = ["Soren", "Murmu", "Hansda", "Kisku", "Tudu", "Hembram", "Marandi", "Baski", "Toppo", "Das"];
const footballGiven = ["Aarav", "Ananya", "Kabir", "Riya", "Arjun", "Meera", "Aditya", "Simran", "Rohan", "Nisha"];
const cricketGiven = ["Priya", "Ravi", "Nisha", "Aman", "Rohit", "Meena", "Sandeep", "Poonam", "Abhishek", "Sunita"];
/** Fictional, reproducible event inputs; all scores pass through the actual engines. */
const playerNames: Record<Sport, string[]> = {
  Football: ["Aarav Soren", "Ananya Murmu", "Kabir Hansda", "Riya Kisku", "Arjun Tudu", "Meera Hembram", "Aditya Kumar", "Simran Marandi", "Rohan Das", "Nisha Soren", "Vikash Yadav", "Pooja Kumari", "Aman Munda", "Priyanka Toppo", "Kunal Thakur", "Sneha Singh", "Rahul Baski", "Jyoti Rani", "Deepak Mahato", "Suman Hansda", "Karan Gupta", "Asha Murmu"],
  Cricket: ["Priya Kumari", "Ravi Soren", "Nisha Murmu", "Aman Kumar", "Rohit Marandi", "Meena Hansda", "Sandeep Das", "Poonam Kisku", "Abhishek Tudu", "Sunita Kumari", "Kunal Soren", "Rekha Murmu", "Mahesh Yadav", "Rani Hembram", "Anil Toppo", "Sita Kisku", "Raj Kumar", "Bina Marandi", "Vinay Das", "Gita Soren", "Deepa Mahato", "Ramesh Hansda"],
};
const opponents = ["Deoghar Rovers", "Ranchi Athletic", "Jamshedpur City XI", "Godda United", "Bokaro Sporting", "Dumka District XI"];
const portrait = (sport: Sport, index: number) => `/demo-portraits/${sport.toLowerCase()}-${String(index + 1).padStart(2, "0")}.svg`;
const awayPlayerNames = ["Vikram Shah", "Sahil Ansari", "Imran Khan", "Ritesh Gupta", "Mohan Yadav", "Pankaj Oraon", "Manish Singh", "Naveen Tirkey", "Sanjay Kumar", "Ankit Das", "Deepak Roy"];
export function populateDemoScenarios(state: Store, count = 30): Store {
  if (!Number.isInteger(count) || count < 20 || count > 32) throw new Error("Demo players per sport must be 20–32.");
  if (state.academies.some((a) => a.id !== "academy-demo")) throw new Error("Demo scenarios require an isolated demo academy.");
  state.schemaVersion = 3;
  const today = todayInIndia();
  const yesterday = shiftISODate(today, -1);
  const historicalStart = `${demoYear-3}-01-08`;
  const historicalSpan = Math.max(0, Math.floor((Date.parse(`${yesterday}T00:00:00.000Z`) - Date.parse(`${historicalStart}T00:00:00.000Z`)) / 86_400_000));
  const historicalDate = (index: number, total: number) => shiftISODate(historicalStart, Math.floor(historicalSpan * index / Math.max(1, total - 1)));
  state.academies[0].name = "Dumka Sports Academy";
  state.academies[0].location = "Dumka, Jharkhand";
  state.players = []; state.matches = []; state.sessions = []; state.cricketProfiles = []; state.footballProfiles = [];
  state.users = state.users.filter((u) => !u.id.startsWith("demo-registration-"));
  state.teams = []; state.teamMemberships = []; state.developmentAssessments = []; state.developmentGoals = []; state.trainingWorkloads = [];
  state.seasons = [demoYear-3,demoYear-2,demoYear-1,demoYear].map((year) => ({ id: `demo-season-${year}`, academyId: "academy-demo", name: `Sample ${year} season`, startDate: `${year}-01-01`, endDate: `${year}-12-31`, status: year === demoYear ? "active" as const : "archived" as const, createdAt: stamp, updatedAt: stamp }));
  const positions = ["GK", "CB", "CB", "LB", "RB", "CDM", "CM", "CAM", "LW", "RW", "ST"] as const;
  const cricketRoles = ["wicketkeeper", "batter", "all_rounder", "fast_bowler", "spin_bowler"];
  for (const sport of ["Cricket", "Football"] as Sport[]) {
    const roster: Player[] = [];
    for (let n = 0; n < count; n++) {
      const id = n === 0 ? sport === "Cricket" ? "DEMO-002" : "DEMO-001" : `DEMO-${sport === "Cricket" ? "C" : "F"}-${String(n + 1).padStart(2, "0")}`;
      const player: Player = { id, academyId: "academy-demo", name: playerNames[sport][n] ?? `${sport === "Cricket" ? cricketGiven[n % 10] : footballGiven[n % 10]} ${surnames[(n + Math.floor(n / 10) * 4) % 10]} ${Math.floor(n / 10) + 1}`, photoDataUrl: portrait(sport, n), age: n % 7 === 6 ? 16 : 18 + n % 8, sport, sports: [sport], position: sport === "Football" ? positions[n % positions.length] : cricketRoles[n % cricketRoles.length], active: true, createdAt: stamp, userId: n === 0 ? sport === "Cricket" ? "demo-player-2" : "demo-player-1" : undefined };
      roster.push(player); state.players.push(player);
      if (sport === "Football") state.footballProfiles.push({ id: `profile-${id}`, academyId: player.academyId, playerId: id, primaryPosition: positions[n % positions.length], secondaryPositions: [], preferredFoot: n % 3 ? "right" : "left", goalkeeper: n % 11 === 0, preferredFormats: ["11v11"], createdAt: stamp, updatedAt: stamp });
      else state.cricketProfiles.push({ id: `profile-${id}`, academyId: player.academyId, playerId: id, primaryRole: n % 5 === 0 ? "wicketkeeper" : n % 5 === 1 ? "batter" : n % 5 === 2 ? "all_rounder" : "bowler", secondaryRoles: [], battingHand: n % 3 ? "right" : "left", battingPreferences: ["flexible"], bowlingArm: n % 5 < 2 ? "not_applicable" : "right", bowlingStyle: n % 5 < 2 ? "not_applicable" : n % 2 ? "fast" : "off_spin", wicketkeeper: n % 5 === 0, preferredFormats: ["T20", "T10"], createdAt: stamp, updatedAt: stamp });
      state.developmentGoals.push({ id: `goal-${id}`, academyId: player.academyId, playerId: id, sport, title: n % 2 ? "Improve consistency in practice" : "Build match decision making", status: "active", actorId: "demo-coach-1", createdAt: stamp, updatedAt: stamp });
      if (n < count - 2) for (let observation = 0; observation < 3; observation++) state.developmentAssessments.push({ id: `assessment-${id}-${observation}`, academyId: player.academyId, playerId: id, sport, role: player.position!, category: "technical", metric: sport === "Football" ? "ball_control" : "batting_control", value: 2 + (n + observation) % 4, unit: "coach scale 1–5", sampleSize: 5 + observation, observedAt: historicDate(155+observation,160), notes: "Sample coach-entered observation", visibility: player.age < 18 ? "coach_only" : "coach_player", actorId: "demo-coach-1" });
    }
    for (let squad = 0; squad < 2; squad++) {
      const teamId = `demo-team-${sport}-${squad}`;
      state.teams.push({ id: teamId, academyId: "academy-demo", sport, name: `${sport} ${squad ? "Development XI" : "Senior XI"}`, ageCategory: "Open", seasonId: `demo-season-${demoYear}`, coachIds: ["demo-coach-1"], active: true, createdAt: stamp, updatedAt: stamp });
      for (const p of roster.slice(squad * 11, squad * 11 + 11)) state.teamMemberships.push({ id: `member-${p.id}`, academyId: p.academyId, teamId, playerId: p.id, joinedAt: stamp });
    }
    for (let day = 0; day < 160; day++) {
      const id = `demo-training-${sport}-${day}`, date = historicalDate(day, 160);
      const attendance = roster.map((p, n) => ({ playerId: p.id, status: (n % 6 === 5 ? day % 3 === 0 : (day + n) % 7 !== 0) ? "Present" as const : "Absent" as const }));
      state.sessions.push({ id, academyId: "academy-demo", date, sport, playerIds: roster.map((p) => p.id), status: "closed", attendance, training: { focus: sport === "Cricket" ? "Batting, bowling and fielding drills" : "Passing, finishing and defensive shape", plannedDurationMinutes: 75 }, createdAt: `${date}T09:00:00.000Z`, closedAt: `${date}T10:15:00.000Z` });
      for (const row of attendance.filter((a) => a.status === "Present")) state.trainingWorkloads.push({ id: `load-${id}-${row.playerId}`, academyId: "academy-demo", sessionId: id, playerId: row.playerId, sport, durationMinutes: 60 + day, perceivedExertion: 3 + day % 5, notes: "Sample coach-entered workload; no sensor measurements", actorId: "demo-coach-1", recordedAt: `${date}T10:15:00.000Z` });
    }
    const matchCount = sport === "Cricket" ? 180 : 210;
    for (let m = 0; m < matchCount; m++) {
      const liveSample = m === matchCount - 1;
      const id = `demo-event-${sport}-${m}`, date = liveSample ? today : historicalDate(m, matchCount - 1), seasonId = `demo-season-${date.slice(0, 4)}`;
      // Rotate the full roster so every established player has a multi-season appearance history.
      const xi = Array.from({ length: 11 }, (_, n) => roster[(n + m * 3) % count]);
      const home = xi.map((p, n) => ({ id: p.id, name: p.name, academyPlayerId: p.id, keeper: n === 0 }));
      const away = home.map((_, n) => ({ id: `${id}-opponent-${n}`, name: awayPlayerNames[n], keeper: n === 0 }));
      const match: Match = { id, academyId: "academy-demo", date, sport, opponent: opponents[m % opponents.length], venue: m % 2 ? "Deoghar Sports Ground" : "Dumka District Sports Ground", status: liveSample ? "scheduled" : "played", scores: [], lineup: xi.map((p) => p.id), createdAt: `${date}T12:00:00.000Z` };
      if (sport === "Football") {
        const rules = createFootballRules("11v11");
        let football = startFootballMatch(createFootballMatch({ rules, homeTeamName: state.academies[0].name, awayTeamName: match.opponent, homeXI: home, awayXI: away, formation: "4-3-3", seasonId }, stamp), stamp);
        const append = (input: Parameters<typeof appendFootballEvent>[1]) => { football = appendFootballEvent(football, { ...input, id: `${id}-${input.clientEventId}` }, stamp).state; };
        for (let n = 1; n <= (liveSample ? 12 : 40); n++) {
          const minute = n * 2, period = minute <= 45 ? "first_half" : "second_half", playerId = home[1 + (n + m) % 10].id;
          append({ clientEventId: `pass-${n}`, type: "pass", minute, period, playerId, relatedPlayerId: home[1 + (n + m + 1) % 10].id, team: "home", outcome: n % 5 ? "success" : "failure", location: { x: 0.18 + ((n * 17 + m * 7) % 65) / 100, y: 0.12 + ((n * 23 + m * 11) % 75) / 100 } });
          if (n % 5 === 0) { append({ clientEventId: `shot-${n}`, type: "shot", minute, period, playerId, team: "home", outcome: n % 10 === 0 ? "on_target" : "off_target", location: { x: 0.72 + ((n + m) % 19) / 100, y: 0.22 + ((n * 3 + m) % 55) / 100 } }); if (n % 10 === 0 && n <= 20 + m * 5) append({ clientEventId: `goal-${n}`, type: "goal", minute, period, playerId, relatedPlayerId: home[1 + (n + m + 1) % 10].id, team: "home" }); }
          if (n % 7 === 0) append({ clientEventId: `tackle-${n}`, type: "tackle", minute, period, playerId, team: "home", outcome: n % 2 ? "success" : "failure" });
        }
        if (!liveSample) football = finishFootballMatch(football, 90, stamp);
        match.football = football; const metrics = deriveFootballMetrics(football);
        match.scores = xi.map((p) => ({ playerId: p.id, value: metrics.players[p.id].goals }));
        if (football.result) match.result = { academyScore: String(football.result.home), opponentScore: String(football.result.away), outcome: football.result.winner === "home" ? "win" : football.result.winner === "away" ? "loss" : "draw" };
      } else {
        const rules = createCricketRules("T10", { playersPerSide: 11, maxOversPerInnings: 10, maxOversPerBowler: 2 });
        let cricket = createCricketMatchState({ format: "T10", playersPerSide: 11, rules, homeTeamName: state.academies[0].name, awayTeamName: match.opponent, homeXI: home, awayXI: away, tossWinner: "home", tossDecision: "bat" }, stamp);
        for (let inningsIndex = 0; inningsIndex < (liveSample ? 1 : 2); inningsIndex++) {
          const batting = inningsIndex === 0 ? home : away, bowling = inningsIndex === 0 ? away : home;
          cricket = startCricketInnings(cricket, { strikerId: batting[0].id, nonStrikerId: batting[1].id, bowlerId: bowling[5].id }, stamp);
          cricket.innings.at(-1)!.id = `${id}-innings-${inningsIndex}`;
          for (let ball = 0; ball < (liveSample ? 20 : 80) && !cricket.innings.at(-1)!.completed; ball++) {
            const score = deriveInningsScorecard(cricket, cricket.innings.at(-1)!);
            const wide = ball === 2, noBall = ball === 9, wicket = !score.freeHitPending && ball % 17 === 16 && score.wickets < 8;
            const batRuns = wicket || wide ? 0 : [0, 1, 0, 2, 4, 1, 0, 6][(ball + m + inningsIndex) % 8];
            const key = `${id}-${inningsIndex}-${ball}`;
            cricket = appendCricketDelivery(cricket, { id: key, clientEventId: key, bowlerId: bowling[5 + Math.floor(score.legalBalls / 6) % 5].id, batRuns, completedRuns: batRuns === 4 || batRuns === 6 ? 0 : batRuns, wideRuns: wide ? 1 : 0, noBallRuns: noBall ? 1 : 0, byeRuns: 0, legByeRuns: 0, penaltyRuns: 0, pitch: { x: 0.18 + ((ball * 13 + m * 3) % 64) / 100, y: 0.12 + ((ball * 17 + m * 7) % 76) / 100 }, ...(batRuns > 0 ? { shotAngle: (ball * 37 + m * 19 + inningsIndex * 41) % 360 } : {}), ...(wicket ? { dismissal: "caught" as const, dismissedPlayerId: score.strikerId, fielderId: bowling[0].id, replacementBatterId: batting[score.wickets + 2].id } : {}) }, key, stamp).state;
            cricket.innings.at(-1)!.dismissals.forEach((d, index) => { d.id = `${id}-${inningsIndex}-dismissal-${index}`; });
          }
        }
        cricket.seasonId = seasonId; match.cricket = cricket;
        const first = deriveInningsScorecard(cricket, cricket.innings[0]); match.scores = xi.map((p) => ({ playerId: p.id, value: first.batters[p.id]?.runs ?? 0 }));
        if (cricket.result) match.result = { academyScore: String(first.total), opponentScore: String(deriveInningsScorecard(cricket, cricket.innings[1]).total), outcome: cricket.result.winner === "home" ? "win" : cricket.result.winner === "away" ? "loss" : "draw", detail: cricket.result.summary };
      }
      state.matches.push(match);
    }
      state.matches.push({ id: `demo-upcoming-${sport}`, academyId: "academy-demo", date: shiftISODate(today, 7), sport, opponent: "Regional Selection XI", venue: "Dumka District Sports Ground", status: "scheduled", scores: [], createdAt: stamp });
  }
  state.players.find((p) => p.id === "DEMO-001")!.sports = ["Football", "Cricket"];
  state.scoutFavorites = [{ id: "demo-favorite", academyId: "academy-demo", scoutId: "demo-scout-1", playerId: "DEMO-001", sport: "Football", createdAt: stamp }];
  state.scoutReports = [{ id: "demo-scout-report", academyId: "academy-demo", scoutId: "demo-scout-1", playerId: "DEMO-001", sport: "Football", title: "Sample observation", notes: "Review completed-match events and attendance before making a trial decision.", createdAt: stamp, updatedAt: stamp }];
  for (const [index, status] of ["pending", "pending", "declined", "suspended"].entries()) {
    const base = state.users.find((u) => u.id === "demo-player-1")!;
    const player = state.players.find((p) => p.id === `DEMO-${index < 2 ? "F" : "C"}-${count - index % 2}`)!;
    if (status !== "declined") player.userId = `demo-registration-${index}`;
    state.users.push({ ...base, id: `demo-registration-${index}`, username: `demo.request.${index}`, displayName: ["Neha Kumari", "Sahil Soren", "Ishita Das", "Ritesh Hansda"][index], email: `applicant-${index}@khelgrid.example`, emailVerifiedAt: index === 0 ? undefined : stamp, status: status as typeof base.status, playerId: player.id, requestedSports: ["Cricket", "Football"], registrationExpiresAt: new Date(Date.parse(demoToday)+30*86400000).toISOString(), createdAt: stamp, decidedAt: index > 1 ? stamp : undefined });
  }
  for (const profile of state.cricketProfiles) if (!validateCricketProfile(profile, profile).ok) throw new Error(`Invalid demo Cricket profile ${profile.id}`);
  for (const profile of state.footballProfiles) if (!validateFootballProfile(profile, profile).ok) throw new Error(`Invalid demo Football profile ${profile.id}`);
  return state;
}
