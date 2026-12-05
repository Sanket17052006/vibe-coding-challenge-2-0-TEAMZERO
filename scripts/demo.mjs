#!/usr/bin/env node
import { readFile, mkdir, writeFile, rename, copyFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { cloneDemoStore } from "../lib/demo-data.ts";
import { assertSingleAcademyState } from "../lib/domain/accounts.ts";
import { deriveInningsScorecard } from "../lib/domain/cricket/scoring.ts";
import { deriveFootballMetrics } from "../lib/domain/football/engine.ts";

if (process.env.NODE_ENV === "production") throw new Error("Demo commands are disabled in production.");
// Deliberately fixed to an ignored local file; never reads database or SMTP configuration.
const directory = path.resolve(".local-data"), file = path.join(directory, "fictional-demo.json");
const command = process.argv[2] ?? "seed";
if (!["seed", "check", "reset", "upgrade"].includes(command)) throw new Error("Choose seed, check, upgrade or reset.");
let previous;
try { previous = JSON.parse(await readFile(file, "utf8")); } catch (e) { if (e.code !== "ENOENT") throw e; }
if (previous && (previous.academies?.length !== 1 || previous.academies[0].id !== "academy-demo")) throw new Error("Refusing to modify a file containing non-demo academy records.");
function check(state) {
  assertSingleAcademyState(state);
  const today=new Date().toISOString().slice(0,10);
  for(const row of [...state.matches.filter(row=>row.status==="played"),...state.sessions.filter(row=>row.status==="closed")]) if(row.date>today) throw Error("Future completed record: "+row.id);
  for (const m of state.matches) {
    if (m.cricket) for (const i of m.cricket.innings) {
      const s = deriveInningsScorecard(m.cricket, i);
      if (s.total !== Object.values(s.batters).reduce((n, b) => n + b.runs, 0) + Object.values(s.extras).reduce((n, v) => n + v, 0)) throw new Error(`Cricket total mismatch: ${m.id}`);
    }
    if (m.football) { const metrics = deriveFootballMetrics(m.football); if (m.result && Number(m.result.academyScore) !== metrics.score.home) throw new Error(`Football score mismatch: ${m.id}`); }
  }
  console.log(`Verified fictional dataset: ${state.players.length} players, ${state.matches.length} fixtures, ${state.sessions.length} training sessions.`);
}
if (command === "check") { if (!previous) throw new Error("Run npm run demo:seed first."); check(previous); }
else if (command === "seed" && previous) { check(previous); console.log("Already seeded; existing local records preserved."); }
else {
  if (command === "reset" && previous) {
    if (!process.stdin.isTTY) throw new Error("Reset requires interactive confirmation. Stop the demo server, then rerun in a terminal.");
    const input = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await input.question("Replace the fictional demo dataset? A backup will be kept. Type RESET FICTIONAL DEMO: "); input.close();
    if (answer !== "RESET FICTIONAL DEMO") throw new Error("Reset cancelled; no records changed.");
  }
  if (command === "upgrade" && previous && (previous.players.some((row) => !row.id.startsWith("DEMO-")) || previous.matches.some((row) => !row.id.startsWith("demo-")) || previous.sessions.some((row) => !row.id.startsWith("demo-")))) throw new Error("Upgrade requires demo-only roster and event records; no data changed.");
  const state = cloneDemoStore(Number(process.env.DEMO_PLAYERS_PER_SPORT || 30));
  if (command === "upgrade" && previous) {
    const generatedUsers = new Set(state.users.map((user) => user.id));
    state.users.push(...previous.users.filter((user) => !generatedUsers.has(user.id)));
    for (const player of state.players) { const previousPlayer = previous.players.find((row) => row.id === player.id); const linked = previousPlayer?.userId; if (linked && state.users.some((user) => user.id === linked)) player.userId = linked; if (previousPlayer?.photoDataUrl && !previousPlayer.photoDataUrl.startsWith("/demo-portraits/")) player.photoDataUrl = previousPlayer.photoDataUrl; }
    state.invitations = previous.invitations ?? []; state.auditEvents = previous.auditEvents ?? []; state.authTokens = previous.authTokens ?? [];
    state.trials = [...state.trials, ...previous.trials.filter((row) => !state.trials.some((generated) => generated.id === row.id))];
  }
  check(state); await mkdir(directory, { recursive: true });
  if (previous) await copyFile(file, `${file}.${Date.now()}.backup`);
  await writeFile(`${file}.tmp`, JSON.stringify(state, null, 2), { mode: 0o600 }); await rename(`${file}.tmp`, file);
  console.log("Fictional demo ready. Start npm run dev:local. Local-only demo password: demo123; usernames: coach.jan, player.aarav, scout.rohan.");
}
