import { isSupportedSport } from "../../sports.ts";
import type { LegacySportRecord, Store } from "../../types";

type RecordWithSport = { id: string; academyId?: string; sport?: unknown; sports?: unknown; [key: string]: unknown };

function sportsOf(record: RecordWithSport): string[] {
  const values = [record.sport, ...(Array.isArray(record.sports) ? record.sports : [])];
  return [...new Set(values.filter((value): value is string => typeof value === "string"))];
}

function archive(state: Store, collection: string, record: RecordWithSport, sport: string, snapshot: unknown = record) {
  const rows = state.legacySportRecords ??= [];
  const id = `${collection}:${record.id}:${sport}`;
  if (!rows.some((row) => row.id === id)) rows.push({
    id, academyId: record.academyId ?? "", sourceCollection: collection,
    sourceId: record.id, sport, reason: "unsupported_sport",
    archivedAt: new Date().toISOString(), record: structuredClone(snapshot),
  } satisfies LegacySportRecord);
}

/** Reversible compatibility normalization: archive unsupported records before excluding them from active views. */
export function migrateLegacySports(input: Store): Store {
  const state = input;
  state.legacySportRecords ??= [];
  state.cricketProfiles ??= [];
  state.footballProfiles ??= [];
  state.teams ??= [];
  state.seasons ??= [];
  state.teamMemberships ??= [];

  for (const academy of state.academies) {
    for (const sport of (academy.sports ?? []).filter((value) => !isSupportedSport(value))) archive(state, "academySports", { id: academy.id, academyId: academy.id, sport }, sport, { ...academy, originalSports: academy.sports });
    academy.sports = [...new Set((academy.sports ?? []).filter(isSupportedSport))];
  }
  for (const user of state.users) {
    if (user.coachSports) {
      for (const sport of user.coachSports.filter((value) => !isSupportedSport(value))) archive(state, "coachSports", { id: user.id, academyId: user.academyId, sport }, sport, { userId: user.id, coachSports: user.coachSports });
      user.coachSports = [...new Set(user.coachSports.filter(isSupportedSport))];
    }
  }

  const activePlayers = [] as Store["players"];
  for (const player of state.players) {
    const originalSports = sportsOf(player);
    const supported = originalSports.filter(isSupportedSport);
    for (const sport of originalSports.filter((value) => !isSupportedSport(value))) archive(state, "players", player, sport, { ...player, originalSports });
    if (!supported.length) continue;
    const nextPrimary = supported.includes(player.sport) ? player.sport : supported[0];
    const requests = player.sportRequests ?? [];
    for (const request of requests) if (!isSupportedSport(request.sport)) archive(state, "playerSportRequests", { id: `${player.id}:${request.id}`, academyId: player.academyId, sport: request.sport }, request.sport, { playerId: player.id, request });
    activePlayers.push({ ...player, sport: nextPrimary, sports: [...new Set(supported)], sportRequests: requests.filter((request) => isSupportedSport(request.sport)) });
  }
  state.players = activePlayers;

  const filterRecords = <T extends RecordWithSport>(collection: string, records: T[]) => records.filter((record) => {
    const observed = sportsOf(record);
    const unsupported = observed.filter((value) => !isSupportedSport(value));
    for (const sport of unsupported) archive(state, collection, record, sport, { ...record, originalSports: observed });
    return isSupportedSport(record.sport);
  });
  state.sessions = filterRecords("sessions", state.sessions);
  state.matches = filterRecords("matches", state.matches);
  state.trials = filterRecords("trials", state.trials);
  state.teams = filterRecords("teams", state.teams);
  const cricketProfiles = [] as NonNullable<Store["cricketProfiles"]>;
  for (const profile of state.cricketProfiles) {
    const player = state.players.find((entry) => entry.id === profile.playerId && entry.academyId === profile.academyId);
    if (player?.sports?.includes("Cricket")) cricketProfiles.push({ ...profile, legacyPosition: profile.legacyPosition ?? player.position });
    else archive(state, "cricketProfiles", { id: profile.id, academyId: profile.academyId, sport: "Cricket" }, "Cricket", profile);
  }
  state.cricketProfiles = cricketProfiles;
  const footballProfiles = [] as NonNullable<Store["footballProfiles"]>;
  for (const profile of state.footballProfiles) {
    const player = state.players.find((entry) => entry.id === profile.playerId && entry.academyId === profile.academyId);
    if (player?.sports?.includes("Football")) footballProfiles.push({ ...profile, legacyPosition: profile.legacyPosition ?? player.position });
    else archive(state, "footballProfiles", { id: profile.id, academyId: profile.academyId, sport: "Football" }, "Football", profile);
  }
  state.footballProfiles = footballProfiles;
  const supportedTeams = [] as NonNullable<Store["teams"]>;
  for (const team of state.teams) {
    if (state.academies.some((academy) => academy.id === team.academyId && academy.sports?.includes(team.sport))) supportedTeams.push(team);
    else archive(state, "teams", team as unknown as RecordWithSport, team.sport, team);
  }
  state.teams = supportedTeams;
  const validSeasons = new Set(state.seasons.filter((season) => state.academies.some((academy) => academy.id === season.academyId)) .map((season) => season.id));
  state.teams = state.teams.map((team) => team.seasonId && !validSeasons.has(team.seasonId) ? { ...team, seasonId: undefined } : team);
  const teamIds = new Set(state.teams.map((team) => team.id));
  const playerKeys = new Set(state.players.map((player) => `${player.academyId}:${player.id}`));
  state.teamMemberships = state.teamMemberships.filter((membership) => teamIds.has(membership.teamId) && state.teams!.some((team) => team.id === membership.teamId && team.academyId === membership.academyId) && playerKeys.has(`${membership.academyId}:${membership.playerId}`));
  state.schemaVersion = 2;
  return state;
}

export function legacySportMigrationReport(state: Store) {
  const migrated = migrateLegacySports(structuredClone(state));
  const byCollection: Record<string, number> = {};
  for (const record of migrated.legacySportRecords ?? []) byCollection[record.sourceCollection] = (byCollection[record.sourceCollection] ?? 0) + 1;
  return { schemaVersion: migrated.schemaVersion, archivedCount: migrated.legacySportRecords?.length ?? 0, byCollection, activeSports: [...new Set(migrated.academies.flatMap((academy) => academy.sports ?? []))].sort() };
}
