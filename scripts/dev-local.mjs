#!/usr/bin/env node
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const nextCli = require.resolve("next/dist/bin/next");
const child = spawn(process.execPath, [nextCli, "dev", "--hostname", "127.0.0.1", ...process.argv.slice(2)], {
  stdio: "inherit",
  env: {
    ...process.env,
    KHELGRID_LOCAL_DATA: "1",
    APP_URL: process.env.APP_URL || `http://127.0.0.1:${process.argv.includes("--port") ? process.argv[process.argv.indexOf("--port") + 1] : "3000"}`,
    KHELGRID_DATA_FILE: process.env.KHELGRID_DATA_FILE || ".local-data/fictional-demo.json",
    MONGODB_URI: "",
    SMTP_USER: "",
    SMTP_PASS: "",
  },
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("error", (error) => { console.error("Could not start the local Next.js server:", error.message); process.exitCode = 1; });
child.on("exit", (code, signal) => { process.exitCode = code ?? (signal ? 1 : 0); });
