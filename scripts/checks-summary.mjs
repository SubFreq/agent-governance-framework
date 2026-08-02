#!/usr/bin/env node
/**
 * checks-summary.mjs — run required checks with summarized output.
 *
 * Runs each named npm script (default: lint typecheck test) and prints ONE line
 * per check: PASS/FAIL, exit code, and the path of the full log. The caller
 * (the orchestrator) reads a full log only when its check fails, keeping raw
 * check output out of session context.
 *
 *   node scripts/checks-summary.mjs            # lint, typecheck, test
 *   node scripts/checks-summary.mjs lint test  # explicit subset
 *
 * Exit code: 0 when every check passes, 1 otherwise. Advisory tooling — the
 * git hooks remain the gate of record.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const checks = process.argv.slice(2).length ? process.argv.slice(2) : ["lint", "typecheck", "test"];
const logDir = mkdtempSync(join(tmpdir(), "checks-"));
let failed = false;

for (const name of checks) {
  const started = Date.now();
  const res = spawnSync("npm", ["run", "--silent", name], { encoding: "utf8" });
  const logPath = join(logDir, `${name.replace(/[^\w.-]/g, "_")}.log`);
  writeFileSync(logPath, `$ npm run ${name}\n${res.stdout ?? ""}${res.stderr ?? ""}`);
  const secs = ((Date.now() - started) / 1000).toFixed(1);
  const ok = res.status === 0;
  if (!ok) failed = true;
  console.log(`${ok ? "PASS" : "FAIL"} ${name} (exit ${res.status ?? "signal"}, ${secs}s) — log: ${logPath}`);
}

process.exit(failed ? 1 : 0);
