import { spawnSync } from "node:child_process";
import { readdirSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
const output = process.argv[2];
if (!output || existsSync(output)) throw Error("Supply a new JSON output path");
const report = {
  node: process.version,
  platform: process.platform,
  checks: [],
};
function run(name, args, env = {}) {
  const start = Date.now();
  const result = spawnSync(process.execPath, args, {
    encoding: "utf8",
    windowsHide: true,
    timeout: 420000,
    maxBuffer: 8 * 1024 * 1024,
    env: { ...process.env, ...env },
  });
  const check = { name, exit: result.status, elapsedMs: Date.now() - start };
  if (name === "tests")
    for (const [, key, value] of (result.stdout ?? "").matchAll(
      /^# (tests|pass|fail|skipped|cancelled|todo) (\d+)/gm,
    ))
      check[key] = Number(value);
  report.checks.push(check);
  console.log(check);
  if (result.status !== 0)
    console.error(
      result.error ?? "",
      result.stdout?.slice(-1400),
      result.stderr?.slice(-1000),
    );
  return result.status === 0;
}
if (
  run("typecheck", ["node_modules/typescript/bin/tsc", "--noEmit"]) &&
  run("bundle", ["node_modules/vite/bin/vite.js", "build", "apps/web"])
) {
  report.bundle = createHash("sha256")
    .update(readFileSync("apps/web/dist/index.html"))
    .digest("hex");
  run("tests", [
    "--import",
    "tsx",
    "--test",
    "--test-concurrency=2",
    "tests/*.test.ts",
    "tests/*.test.mjs",
  ]);
  for (const file of readdirSync("tests").sort()) {
    if (
      !/^(?:.*-)?browser\.mjs$/.test(file) ||
      ["express-browser.mjs", "language-browser.mjs"].includes(file)
    )
      continue;
    run(file, ["--import", "tsx", "tests/" + file]);
  }
}
writeFileSync(output, JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
if (report.checks.some((x) => x.exit !== 0)) process.exitCode = 1;
