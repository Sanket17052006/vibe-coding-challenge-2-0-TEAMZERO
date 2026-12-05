import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile, writeFile, unlink } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const port = process.argv[2] ?? "3141";
assert.match(port, /^\d{4,5}$/);
let base = `http://127.0.0.1:${port}`;
const fixture = `.local-data/acceptance-${randomUUID()}.json`;
const seed = JSON.parse(await readFile(".local-data/fictional-demo.json", "utf8"));
assert.equal(seed.academies.length, 1);
assert.equal(seed.academies[0].id, "academy-demo");
const ids = Array.from({ length: 8 }, (_, i) => `DEMO-ACCEPT-${i + 1}`);
const academyId = "academy-demo";
const players = ids.map((id, i) => ({
  id, academyId, name: `Acceptance player ${i + 1}`, age: i === 1 ? 17 : 22, active: true,
  sport: i > 5 ? "Football" : "Cricket", sports: i === 0 ? ["Cricket", "Football"] : [i > 5 ? "Football" : "Cricket"],
}));
players.push({ ...players[7], id: "DEMO-ACCEPT-9", name: "Acceptance player 9" });
const users = seed.users.filter(user => ["coach.jan", "scout.rohan", "player.aarav"].includes(user.username));
assert.equal(users.length, 3);
users.find(user => user.role === "player").playerId = ids[5];
const sports = ["Cricket", "Football"];
const sessions = sports.flatMap(sport => [1, 2].map(n => {
  const roster = players.filter(player => player.sports.includes(sport));
  return { id: `attendance-${sport}-${n}`, academyId, sport, date: `2025-01-0${n}`, status: "closed",
    playerIds: roster.map(player => player.id), attendance: roster.map(player => ({ playerId: player.id, status: "Present" })) };
}));
const matches = sessions.map(session => ({
  id: `match-${session.id}`, academyId, sport: session.sport, date: session.date, opponent: "Acceptance XI", status: "played",
  scores: session.playerIds.map((playerId, index) => ({ playerId, value: (10 - index) * (session.sport === "Football" ? 1 : 10) })),
}));
await writeFile(fixture, JSON.stringify({ academies: seed.academies, users, players: [...players, { ...players[0], id: "DEMO-FOREIGN", academyId: "other-academy" }], sessions, matches, trials: [], auditEvents: [] }), { flag: "wx" });
let logs = "";
function startServer(port) {
  logs = "";
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", port], {
    env: { ...process.env, NODE_ENV: "development", KHELGRID_DATA_FILE: fixture, KHELGRID_LOCAL_DATA: "1",
      MONGODB_URI: "", SMTP_USER: "", SMTP_PASS: "", APP_URL: base },
    stdio: ["ignore", "pipe", "pipe"],
  });
  for (const stream of [child.stdout, child.stderr]) stream.on("data", chunk => { logs = (logs + chunk).slice(-12000); });
  return child;
}
async function ready(child) {
  for (let attempt = 0; !logs.includes("Ready in"); attempt++) {
    if (attempt >= 150 || child.exitCode !== null) throw Error("Isolated acceptance server failed to start.");
    await delay(200);
  }
}
async function stop(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise(resolve => child.once("exit", resolve));
  child.kill();
  await Promise.race([exited, delay(5000).then(() => { throw Error("Isolated server failed to stop."); })]);
}
let server = startServer(port);
async function request(path, { method = "GET", body, cookie, expected = 200 } = {}) {
  const response = await fetch(base + path, { method, headers: { Origin: base, "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(45000) });
  const data = await response.json();
  assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(data)}`);
  return { data, cookie: response.headers.get("set-cookie")?.split(";")[0] };
}
try {
  await ready(server);
  const [coach, scout, player] = await Promise.all(["coach", "scout", "player"].map(async role => {
    const login = await request("/api/auth/demo", { method: "POST", body: { role } });
    assert.ok(login.cookie);
    return login.cookie;
  }));
  await request("/api/auth/demo", { method: "POST", body: { role: "constructor" }, expected: 400 });
  await request("/api/auth/login", { method: "POST", body: { username: "coach.jan", password: "incorrect" }, expected: 401 });
  const names = { coach: "coach.jan", scout: "scout.rohan", player: "player.aarav" };
  for (const [role, username] of Object.entries(names)) {
    const signedIn = await request("/api/auth/login", { method: "POST", body: { username, password: "demo123", demoRole: role } });
    assert.equal(signedIn.data.user.role, role);
    assert.equal((await request("/api/bootstrap", { cookie: signedIn.cookie })).data.user.role, role);
    const signedOut = await request("/api/auth/logout", { cookie: signedIn.cookie, method: "POST", body: {} });
    assert.equal(signedOut.cookie?.split("=")[1], "");
  }
  await request("/api/auth/login", { method: "POST", body: { username: names.player, password: "demo123", demoRole: "coach" }, expected: 403 });
  const createPlayer = (body, expected, cookie = coach) => request("/api/players", { method: "POST", body, cookie, expected });
  for (const cookie of [scout, player]) await createPlayer({ name: "No access", age: 20, sport: "Cricket" }, 403, cookie);
  for (const body of [{ name: "Bad age", age: 4, sport: "Cricket" }, { name: "Bad sport", age: 20, sport: "Rugby" }, { age: 20, sport: "Cricket" }, {name:{}, age:[20], sport:"Cricket"}, []]) await createPlayer(body, 400);
  const created = [];
  for (const sports of [["Cricket"], ["Football"], ["Cricket", "Football"]]) {
    const result = await createPlayer({ name: "Same name", age: 20, sports }, 201);
    assert.deepEqual(result.data.player.sports, sports);
    created.push(result.data.player.id);
  }
  assert.equal(new Set(created).size, 3);
  const refreshed = (await request("/api/bootstrap", { cookie: coach })).data;
  assert.ok(created.every(id => refreshed.players.some(row => row.id === id)));
  assert.ok(!refreshed.players.some(row => row.id === "DEMO-FOREIGN"));
  await request("/api/players/DEMO-FOREIGN", { cookie: coach, method: "PATCH", body: { bio: "Invalid change" }, expected: 404 });
  console.log("Phase 1: three credential logins and logout cookies, role mismatch, valid Cricket/Football/dual-sport creation, malformed input and cross-academy isolation passed.");
  const endpoint = "/api/trial-squads";
  await request(endpoint, { expected: 401 });
  const mutation = (body, expected = 200, cookie = coach) => request(endpoint, { method: "POST", body, cookie, expected });
  const list = async cookie => (await request(endpoint, { cookie })).data.squads;
  const find = async id => (await list(coach)).find(item => item.id === id);
  async function generate(sport, date) {
    return (await mutation({ action: "generate", sport, date })).data.id;
  }
  const date = "2030-01-02";
  assert.deepEqual(await list(coach), [], "Older fixtures without trialSquads must load as an empty list");
  const cricketId = await generate("Cricket", date);
  assert.equal(await generate("Cricket", date), cricketId);
  const cricket = await find(cricketId);
  assert.deepEqual(cricket.selected.map(row => row.playerId), ids.slice(0, 5));
  assert.deepEqual(cricket.selected.map(row => row.average), [100, 90, 80, 70, 60]);
  const own = (await list(player)).find(row => row.id === cricketId);
  assert.equal(own.included, false);
  assert.equal(own.average, 50);
  assert.ok(!("selected" in own) && !("playerId" in own));
  const scoutSquad = (await list(scout)).find(row => row.id === cricketId);
  assert.deepEqual(scoutSquad.selected.map(row => row.playerId), [ids[0], ...ids.slice(2, 5)]);
  assert.ok(!JSON.stringify(scoutSquad).includes(ids[1]));
  assert.ok(scoutSquad.selected.every(row => row.ready && !("attendance" in row)));
  assert.ok(!("revision" in scoutSquad) && !("candidates" in scoutSquad));
  for (const cookie of [scout, player]) await mutation({ action: "lock", id: cricketId, revision: 0 }, 403, cookie);
  console.log("A: Top five, sixth OUT, own average, youth privacy and role restrictions passed.");

  const footballId = await generate("Football", "2030-01-03");
  const short = await find(footballId);
  assert.equal(short.selected.length, 4);
  await mutation({ action: "lock", id: footballId, revision: short.revision });
  assert.equal((await find(footballId)).status, "locked");
  console.log("B: Four-player short squad and permanent lock passed.");

  const conflictId = await generate("Football", date);
  const conflict = await find(conflictId);
  assert.equal(conflict.selected.length, 3);
  const result = await mutation({ action: "add", id: conflictId, revision: conflict.revision, incomingId: ids[0] }, 409);
  assert.match(result.data.error, /already assigned/);
  assert.deepEqual((await find(cricketId)).selected, cricket.selected);
  assert.deepEqual((await find(conflictId)).selected, conflict.selected);
  await mutation({ action: "replace", id: cricketId, revision: 0, outgoingId: ids[4], incomingId: ids[5] });
  assert.equal((await find(cricketId)).manuallyAdjusted, true);
  assert.equal((await list(player)).find(row => row.id === cricketId).included, true);
  console.log("C: Cross-sport conflict rejection and valid replacement passed.");

  await mutation({ action: "lock", id: cricketId, revision: 0 }, 409);
  await mutation({ action: "lock", id: cricketId, revision: 1 });
  const locked = await find(cricketId);
  for (const action of ["replace", "remove", "lock", "delete", "update"]) await mutation({ action, id: cricketId, revision: 2, date: "2030-02-01", sport: "Football" }, 409);
  await mutation({ action: "generate", sport: "Cricket", date }, 409);
  assert.deepEqual(await find(cricketId), locked);
  console.log("D: Stale revision, locked mutations and regeneration rejected.");

  const activity = { date: "2025-03-01", sport: "Cricket" };
  const { session } = (await request("/api/sessions", { cookie: coach, method: "POST", expected: 201, body: activity })).data;
  const sessionUrl = `/api/sessions/${session.id}`;
  for (const [body, expected] of [
    [{ action: "mark", playerId: ids[1], status: "Absent" }, 200],
    [{ action: "markUnmarkedPresent" }, 200],
    [{ action: "close" }, 200],
    [{ action: "mark", playerId: ids[1], status: "Present" }, 409],
  ]) await request(sessionUrl, { cookie: coach, method: "PATCH", body, expected });
  const { match } = (await request("/api/matches", { cookie: coach, method: "POST", expected: 201, body: { ...activity, opponent: "Academy Acceptance XI" } })).data;
  const matchUrl = `/api/matches/${match.id}`;
  const final = { academyScore: "100", opponentScore: "80", outcome: "win" };
  await request(matchUrl, { cookie: coach, method: "PATCH", expected: 400, body: { result: final, scores: [{ playerId: ids[1], value: 7 }] } });
  const scored = await request(matchUrl, { cookie: coach, method: "PATCH", body: { result: final, scores: [{ playerId: ids[5], value: 7 }] } });
  assert.equal(scored.data.match.status, "played");
  assert.equal(scored.data.match.scores[0].playerId, ids[5]);
  const after = (await list(player)).find(row => row.id === cricketId);
  assert.equal(after.average, 50);
  assert.equal(after.status, "locked");
  const persisted = JSON.parse(await readFile(fixture, "utf8"));
  assert.ok(persisted.trialSquads.some(row => row.id === cricketId && row.status === "locked"));
  assert.ok(persisted.matches.some(row => row.id === match.id && row.status === "played"));
  console.log("E: Closed attendance immutable, absent scorer refused, present score persisted and historical average unchanged.");
  for (const sport of sports) {
    const isCricket = sport === "Cricket";
    const format = isCricket ? "T10" : "custom";
    const opponent = "Acceptance Roster XI";
    const homePlayerIds = isCricket ? [ids[0], ids[5]] : [ids[0], ids[6], ids[7]];
    const awayPlayers = isCricket ? ["Away one", "Away two"] : ["Away one", "Away two", "Away three"];
    const schedule = async date => (await request("/api/matches", { cookie: coach, method: "POST", expected: 201,
      body: { date, sport, opponent, format } })).data.match;
    const url = id => `/api/${sport.toLowerCase()}/matches/${id}`;
    const config = { action: "configure", format, playersPerSide: homePlayerIds.length, homePlayerIds, awayPlayers,
      ...(isCricket ? { tossWinner: "home", tossDecision: "bat", awayKeeperName: "Away one" }
        : { homeBenchIds: [players[8].id], awayBench: ["Away substitute"], awayKeeperIndex: 0 }) };
    const historical = await schedule("2025-01-01");
    await request(url(historical.id), { cookie: coach, method: "POST", body: config });
    const current = await schedule("2025-01-02");
    const suggested = await request(url(current.id), { cookie: coach });
    const prior = suggested.data.previous[0];
    assert.ok(prior, `Missing ${sport} historical roster`);
    assert.deepEqual(isCricket ? prior.homeIds : prior.homeXI.map(row => row.id), homePlayerIds);
    assert.deepEqual((isCricket ? prior.away : prior.awayXI).map(row => row.name), awayPlayers);
    if (!isCricket) assert.equal(prior.homeBench[0].id, players[8].id);
    const configured = (await request(url(current.id), { cookie: coach, method: "POST", body: config })).data[sport.toLowerCase()];
    const start = isCricket
      ? { action: "startInnings", strikerId: homePlayerIds[0], nonStrikerId: homePlayerIds[1], bowlerId: configured.awayXI[0].id }
      : { action: "start" };
    const started = (await request(url(current.id), { cookie: coach, method: "POST",
      body: { ...start, expectedRevision: configured.revision } })).data[sport.toLowerCase()];
    assert.ok(started.revision > configured.revision);
    await request(url(current.id), { cookie: player, expected: 403 });
    await request(url(current.id), { cookie: coach, method: "POST", body: config, expected: 409 });
    console.log(`${sport}: compatible roster history, setup, match start and overwrite rejection passed.`);
  }
  const query = await request("/api/scouting/query", { cookie: coach, method: "POST",
    body: { query: "Ready Cricket players ranked by average match score" } });
  assert.equal(query.data.interpretation.metric, "averageMatchScore");
  assert.ok(query.data.rows.length >= 5);
  console.log("Statistical query API and all three demo logins passed.");
  if (process.env.KHELGRID_SMOKE_CHROME) {
    const { checkRenderedTrialSquads } = await import("./smoke-phase2-browser.mjs");
    await checkRenderedTrialSquads(base, process.env.KHELGRID_SMOKE_CHROME);
  }
  const squadsBeforeRestart = await list(coach);
  await stop(server);
  const restartPort = String(Number(port) + 1);
  assert.ok(Number(restartPort) <= 65535);
  base = `http://127.0.0.1:${restartPort}`;
  server = startServer(restartPort);
  await ready(server);
  const restartedCoach = (await request("/api/auth/demo", { method: "POST", body: { role: "coach" } })).cookie;
  assert.deepEqual(await list(restartedCoach), squadsBeforeRestart);
  const restarted = (await request("/api/bootstrap", { cookie: restartedCoach })).data;
  assert.ok(sessions.every(row => restarted.sessions.some(saved => saved.id === row.id)));
  assert.ok(matches.every(row => restarted.matches.some(saved => saved.id === row.id)));
  assert.ok(players.every(row => restarted.players.some(saved => saved.id === row.id)));
  await mutation({ action: "remove", id: cricketId, revision: 2 }, 409, restartedCoach);
  console.log("Restart: existing players, sessions and matches retained, all Trial Squads reloaded and the lock remained enforced.");
} catch (error) {
  console.error(logs);
  throw error;
} finally {
  try { await stop(server); }
  finally { await unlink(fixture).catch(error => { if (error.code !== "ENOENT") throw error; }); }
}