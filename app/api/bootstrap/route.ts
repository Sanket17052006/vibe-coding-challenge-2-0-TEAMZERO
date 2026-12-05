import { NextResponse } from "next/server";
import { currentUser, publicUser } from "../../../lib/auth";
import { getStore } from "../../../lib/store";
import { errorResponse } from "../../../lib/http";
import { Player, Session, Match, Trial } from "../../../lib/types";
import { playerParticipatedInPlayedMatch, sportStatsForPlayer } from "../../../lib/readiness";
import { isScoutEligibleForSport } from "../../../lib/domain/scouting/eligibility";

function decorate(players: Player[], sessions: Session[], matches: Match[]) {
  return players.map((player) => {
    const playerSports = player.sports ?? [player.sport];
    const sportStats = sportStatsForPlayer(player, sessions, matches);
    const primary = sportStats.find((entry) => entry.sport === player.sport) ?? sportStats[0];
    return { ...player, sports: playerSports, sportStats, attendance: primary?.attendance ?? 0, matches: primary?.matches ?? 0, score: primary?.score ?? 0, status: sportStats.some((entry) => entry.status === "Ready") ? "Ready" as const : "Developing" as const };
  });
}

function sortTrials(trials: Trial[]) {
  return [...trials].sort((a, b) => a.status === b.status ? b.createdAt.localeCompare(a.createdAt) : a.status === "active" ? -1 : 1);
}

function academyParticipants(match: Match, academyPlayerIds: Set<string>): string[] {
  const ids = [
    ...(match.lineup ?? []),
    ...match.scores.map((score) => score.playerId),
    ...(match.cricket ? [...match.cricket.homeXI, ...match.cricket.awayXI].map((player) => player.academyPlayerId ?? player.id) : []),
    ...(match.football ? [...match.football.homeXI, ...match.football.awayXI, ...match.football.homeBench, ...match.football.awayBench].map((player) => player.academyPlayerId ?? player.id) : []),
    ...(match.football?.participation ?? []).map((entry) => entry.playerId),
  ];
  return [...new Set(ids.filter((id) => academyPlayerIds.has(id)))];
}

export async function GET() {
  try {
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: "Please log in to continue." }, { status: 401 });
    const state = await getStore();
    const isSampleAcademy = process.env.KHELGRID_LOCAL_DATA === "1" && process.env.NODE_ENV !== "production" && process.env.KHELGRID_DATA_FILE?.replaceAll("\\", "/").endsWith(".local-data/fictional-demo.json");
    const sampleAcademy = state.academies.find((entry) => entry.id === "academy-demo");
    if (isSampleAcademy && sampleAcademy) { sampleAcademy.name = "Dumka Sports Academy"; sampleAcademy.location = "Dumka, Jharkhand"; }
    const academy = state.academies.find((entry) => entry.id === user.academyId);
    if (!academy) return NextResponse.json({ error: "This account is not linked to an academy." }, { status: 403 });

    const academyPlayers = state.players.filter((entry) => entry.academyId === academy.id);
    const academySessions = state.sessions.filter((entry) => entry.academyId === academy.id);
    const academyMatches = state.matches.filter((entry) => entry.academyId === academy.id);
    const cleanMatches = academyMatches;
    const decorated = decorate(academyPlayers, academySessions, cleanMatches);
    const offeredSports = academy.sports ?? [];
    const players = user.role === "coach"
      ? decorated.filter((player) => user.isOwner || !user.coachSports || player.sports.some((sport) => user.coachSports?.includes(sport))).map((player) => {
          if (user.isOwner || !user.coachSports) return player;
          const sports = player.sports.filter((sport) => user.coachSports?.includes(sport));
          const sportStats = player.sportStats.filter((entry) => sports.includes(entry.sport));
          const primary = sportStats[0];
          return { ...player, sports, sport: sports[0] ?? player.sport, sportStats, attendance: primary?.attendance ?? 0, matches: primary?.matches ?? 0, score: primary?.score ?? 0, status: sportStats.some((entry) => entry.status === "Ready") ? "Ready" as const : "Developing" as const };
        })
      : user.role === "scout"
        ? decorated.filter((player) => player.academyId === academy.id && player.sportStats.some((entry) => offeredSports.includes(entry.sport) && isScoutEligibleForSport(player, entry.sport, academySessions, academyMatches)))
        : decorated.filter((player) => player.academyId === academy.id && player.id === user.playerId);

    const scopedPlayers = user.role === "coach" ? players
      : user.role === "scout" ? players.map((player) => {
          const sportStats = player.sportStats.filter((entry) => offeredSports.includes(entry.sport) && isScoutEligibleForSport(player, entry.sport, academySessions, academyMatches));
          const sports = sportStats.map((entry) => entry.sport);
          const { sportRequests: _privateRequests, ...publicPlayer } = player;
          return { ...publicPlayer, sports, sport: sports[0] ?? player.sport, sportStats };
        })
      : players.map(({ id, name, age, sport, sports, sportRequests, sportStats, photoDataUrl, position, heightCm, weightKg, bio, active, attendance, matches: matchCount, score, status }) => ({ id, name, age, sport, sports, sportRequests, sportStats, photoDataUrl, position, heightCm, weightKg, bio, active, attendance, matches: matchCount, score, status }));

    const sessions = user.role === "coach"
      ? academySessions.filter((session) => user.isOwner || !user.coachSports || user.coachSports.includes(session.sport))
      : user.role === "player"
        ? academySessions.filter((session) => session.status === "closed" && session.attendance.some((row) => row.playerId === user.playerId)).map((session) => ({ ...session, playerIds: [user.playerId!], attendance: session.attendance.filter((row) => row.playerId === user.playerId) }))
        : [];
    const matches = user.role === "coach"
      ? academyMatches.filter((match) => user.isOwner || !user.coachSports || user.coachSports.includes(match.sport))
      : user.role === "player"
        ? academyMatches.filter((match) => {
            if (match.status === "played") return match.scores.some((score) => score.playerId === user.playerId);
            const player = decorated.find((entry) => entry.id === user.playerId);
            return Boolean(player && (player.sports ?? [player.sport]).includes(match.sport) && (!match.lineup?.length || match.lineup.includes(player.id)));
          }).map((match) => { const { lineup, ...matchView } = match; return { ...matchView, scores: match.status === "played" ? match.scores.filter((score) => score.playerId === user.playerId) : [] }; })
        : user.role === "scout"
        ? academyMatches.filter((match) => match.status === "played" && players.some((player) => player.sportStats.some((stat) => stat.sport === match.sport && stat.status === "Ready") && playerParticipatedInPlayedMatch(player.id, match.sport, match))).map((match) => {
              const visiblePlayerIds = new Set(players.filter((player) => player.sportStats.some((stat) => stat.sport === match.sport && stat.status === "Ready")).map((player) => player.id));
              const allAcademyParticipantsReady = academyParticipants(match, new Set(academyPlayers.map((player) => player.id))).every((playerId) => visiblePlayerIds.has(playerId));
              const { lineup, cricket, football, ...matchView } = match;
              return {
                ...matchView,
                ...(allAcademyParticipantsReady && cricket ? { cricket } : {}),
                ...(allAcademyParticipantsReady && football ? { football } : {}),
                ...(lineup ? { lineup: lineup.filter((playerId) => visiblePlayerIds.has(playerId)) } : {}),
                scores: match.scores.filter((score) => visiblePlayerIds.has(score.playerId)),
              };
            })
          : [];
    const trials = sortTrials(user.role === "coach"
      ? state.trials.filter((trial) => trial.academyId === academy.id && (user.isOwner || !user.coachSports || user.coachSports.includes(trial.sport)))
      : user.role === "scout"
        ? state.trials.filter((trial) => {
            if (trial.academyId !== academy.id || trial.scoutId !== user.id) return false;
            const player = academyPlayers.find((entry) => entry.id === trial.playerId);
            return Boolean(player && isScoutEligibleForSport(player, trial.sport, academySessions, academyMatches));
          })
        : state.trials.filter((trial) => trial.academyId === academy.id && trial.playerId === user.playerId));
    const pendingSportRequests = user.role === "coach" ? academyPlayers.flatMap((player) => {
      const member = state.users.find((entry) => entry.id === player.userId && entry.academyId === academy.id && entry.status === "active");
      return member ? (player.sportRequests ?? []).filter((request) => request.status === "pending" && (user.isOwner || !user.coachSports || user.coachSports.includes(request.sport))).map((request) => ({ playerId: player.id, playerName: player.name, sport: request.sport, requestId: request.id, requestedAt: request.requestedAt })) : [];
    }) : [];
    const safeAcademy = { id: academy.id, name: academy.name, location: academy.location, code: user.role === "coach" ? academy.code : "", sports: academy.sports ?? [] };
    const fixtureSummaries = matches.map(match => {
      const {cricket,football,...fixture} = match as Match;
      return {
        ...fixture,
        cricket: cricket && {phase:cricket.phase,rules:{format:cricket.rules.format}},
        football: football && {phase:football.phase,rules:{format:football.rules.format}},
      };
    });
    return NextResponse.json({
      user: publicUser(user), academy: safeAcademy, players: scopedPlayers, sessions, matches:fixtureSummaries, trials,
      pendingUsers: user.role === "coach" ? state.users.filter((entry) => entry.academyId === academy.id && entry.status === "pending" && (entry.role !== "coach" || user.isOwner)).map(publicUser) : [],
      pendingSportRequests,
      activeCoaches: user.role === "coach" ? state.users.filter((entry) => entry.academyId === academy.id && entry.role === "coach" && entry.status === "active").map(publicUser) : [],
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}
