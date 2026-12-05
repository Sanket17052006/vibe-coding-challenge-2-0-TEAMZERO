#!/usr/bin/env node
import { copyFile, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { legacySportMigrationReport, migrateLegacySports } from "../lib/domain/shared/sport-migration.ts";

if (process.env.MONGODB_URI) {
  console.error("Refusing to run: this migration tool is for local JSON files only; MONGODB_URI must be blank.");
  process.exit(1);
}
const apply = process.argv.includes("--apply");
const supplied = process.argv.find((arg) => arg.startsWith("--file="))?.slice("--file=".length);
const cwd = process.cwd();
const target = path.resolve(cwd, supplied || ".local-data/player-profile-demo.json");
const relative = path.relative(cwd, target);
const insideWorkspace = relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
const nestedDuplicate = relative.split(path.sep).some((segment) => segment.toLowerCase() === "test-khelgrid");
if (!insideWorkspace || nestedDuplicate) {
  console.error("Refusing to read outside the outer workspace or inside the nested duplicate.");
  process.exit(1);
}
let state;
try { state = JSON.parse(await readFile(target, "utf8")); }
catch (error) { console.error(`Could not read local JSON data at ${relative}: ${error instanceof Error ? error.message : error}`); process.exit(1); }
const report = legacySportMigrationReport(state);
console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", file: relative, ...report }, null, 2));
if (!apply) {
  console.log("Dry run only. Pass --apply to write a timestamped backup and migrated local JSON.");
  process.exit(0);
}
const migrated = migrateLegacySports(state);
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const backup = `${target}.pre-sport-migration-${stamp}.bak`;
await copyFile(target, backup);
const temp = `${target}.${process.pid}.tmp`;
try {
  await writeFile(temp, JSON.stringify(migrated, null, 2), { encoding: "utf8", mode: 0o600 });
  await rename(temp, target);
  console.log(`Migration written. Original preserved at ${path.relative(cwd, backup)}.`);
} catch (error) {
  console.error("Migration write failed; the original file and backup were preserved.");
  throw error;
}
