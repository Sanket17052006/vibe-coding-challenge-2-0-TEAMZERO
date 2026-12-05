import { NextRequest, NextResponse } from "next/server";
import { getStore, mutateStore, recordAudit } from "../../../lib/store";
import { requireRole } from "../../../lib/auth";
import { badRequest, errorResponse, readJsonBody } from "../../../lib/http";
import { isSupportedSport, SPORTS } from "../../../lib/sports";
import type { Sport } from "../../../lib/sports";
import { rateLimit } from "../../../lib/rate-limit";
export async function GET(request: NextRequest) {
  try {
  const limited = await rateLimit(request, "academy-lookup", "", 60, 60 * 60 * 1000);
  if (limited) return limited;
  const code = String(request.nextUrl.searchParams.get("code") || "").trim().toUpperCase();
  const state = await getStore();
  const academy = state.academies.find((entry) => entry.code === code);
  if (!code || !academy) return NextResponse.json({ error: "No academy found for that code." }, { status: 404 });
  return NextResponse.json({ academy: { name: academy.name, location: academy.location, sports: academy.sports ?? [] } });
  } catch (error) { return errorResponse(error); }
}

export async function PATCH(request: NextRequest) {
  try {
    const actor = await requireRole("coach");
    if (!actor.isOwner) return NextResponse.json({ error: "Only the academy owner can change the sports offered by this academy." }, { status: 403 });
    const body = await readJsonBody(request);
    if (!body || !Array.isArray(body.sports)) return badRequest("Send the academy sports as a JSON array.");
    const sports = [...new Set(body.sports.map((value: unknown) => String(value).trim()))];
    if (sports.length > SPORTS.length || sports.some((sport) => !isSupportedSport(sport))) return NextResponse.json({ error: "Choose Cricket, Football, or both." }, { status: 400 });
    const result = await mutateStore((state) => {
      const academy = state.academies.find((entry) => entry.id === actor.academyId);
      if (!academy) return { error: "Academy is not set up.", status: 404 };
      const removed = (academy.sports ?? []).filter((sport) => !sports.includes(sport));
      const occupied = removed.find((sport) => state.players.some((player) => player.academyId === academy.id && player.active && (player.sports ?? [player.sport]).includes(sport)) || state.teams?.some((team) => team.academyId === academy.id && team.active && team.sport === sport));
      if (occupied) return { error: `Archive active ${occupied} players and teams before removing that sport from the academy.`, status: 409 };
      const currentSports = academy.sports ?? [];
      for (const sport of removed) if (currentSports.includes(sport)) {
        const now = new Date().toISOString();
        for (const player of state.players.filter((entry) => entry.academyId === academy.id && (entry.sports ?? [entry.sport]).includes(sport))) {
          const key = `players:${player.id}:${sport}`;
          if (!state.legacySportRecords?.some((row) => row.id === key)) state.legacySportRecords!.push({ id: key, academyId: academy.id, sourceCollection: "players", sourceId: player.id, sport, reason: "unsupported_sport", archivedAt: now, record: structuredClone(player) });
          player.sports = (player.sports ?? [player.sport]).filter((entry) => entry !== sport) as typeof player.sports;
          if (player.sport === sport && player.sports?.length) player.sport = player.sports[0];
          if (!player.sports?.length) { player.active = false; player.archivedAt = now; }
        }
        for (const player of state.players.filter((entry) => entry.academyId === academy.id)) for (const request of player.sportRequests ?? []) if (request.sport === sport && request.status === "pending") { const key = `playerSportRequests:${player.id}:${request.id}`; if (!state.legacySportRecords?.some((row) => row.id === key)) state.legacySportRecords!.push({ id: key, academyId: academy.id, sourceCollection: "playerSportRequests", sourceId: request.id, sport, reason: "unsupported_sport", archivedAt: now, record: structuredClone({ playerId: player.id, request }) }); }
        for (const player of state.players) player.sportRequests = (player.sportRequests ?? []).filter((request) => request.sport !== sport);
        for (const record of state.sessions.filter((entry) => entry.academyId === academy.id && entry.sport === sport)) if (!state.legacySportRecords?.some((row) => row.id === `sessions:${record.id}:${sport}`)) state.legacySportRecords!.push({ id: `sessions:${record.id}:${sport}`, academyId: academy.id, sourceCollection: "sessions", sourceId: record.id, sport, reason: "unsupported_sport", archivedAt: now, record: structuredClone(record) });
        for (const record of state.matches.filter((entry) => entry.academyId === academy.id && entry.sport === sport)) if (!state.legacySportRecords?.some((row) => row.id === `matches:${record.id}:${sport}`)) state.legacySportRecords!.push({ id: `matches:${record.id}:${sport}`, academyId: academy.id, sourceCollection: "matches", sourceId: record.id, sport, reason: "unsupported_sport", archivedAt: now, record: structuredClone(record) });
        for (const record of state.teams!.filter((entry) => entry.academyId === academy.id && entry.sport === sport)) if (!state.legacySportRecords?.some((row) => row.id === `teams:${record.id}:${sport}`)) state.legacySportRecords!.push({ id: `teams:${record.id}:${sport}`, academyId: academy.id, sourceCollection: "teams", sourceId: record.id, sport, reason: "unsupported_sport", archivedAt: now, record: structuredClone(record) });
        state.sessions = state.sessions.filter((entry) => !(entry.academyId === academy.id && entry.sport === sport));
        state.matches = state.matches.filter((entry) => !(entry.academyId === academy.id && entry.sport === sport));
        state.teams = state.teams!.filter((entry) => !(entry.academyId === academy.id && entry.sport === sport));
        state.cricketProfiles = state.cricketProfiles!.filter((entry) => !(sport === "Cricket" && entry.academyId === academy.id));
        state.footballProfiles = state.footballProfiles!.filter((entry) => !(sport === "Football" && entry.academyId === academy.id));
      }
      academy.sports = sports as Sport[];
      for (const player of state.players.filter((entry) => entry.academyId === academy.id)) for (const request of player.sportRequests ?? []) if (removed.includes(request.sport) && request.status === "pending") { request.status = "declined"; request.decidedAt = new Date().toISOString(); request.decidedBy = actor.id; }
      recordAudit(state, actor.id, "academy.sports.updated", academy.id, { sports: sports.join(", ") });
      return { sports };
    });
    return "error" in result ? NextResponse.json({ error: result.error }, { status: result.status }) : NextResponse.json(result);
  } catch (error) { return errorResponse(error); }
}
