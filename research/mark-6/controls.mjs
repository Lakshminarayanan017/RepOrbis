import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
const out =
  process.argv[2] ??
  "validation/mark-6/controls-" +
    new Date().toISOString().replace(/[:.]/g, "-") +
    ".json";
if (existsSync(out)) throw Error("Choose a new report filename");
const tests = [
  "tests/directory.test.mjs",
  "tests/private-fixture.test.mjs",
  "tests/revocation.test.mjs",
  "tests/authority.test.mjs",
  "tests/tenant-access.test.mjs",
];
const files = [
  ...tests,
  "packages/core/directory.ts",
  "research/mark-6/private-fixture.mjs",
  "packages/core/access.ts",
  "packages/core/store.ts",
  "apps/api/server.ts",
  "apps/api/coordinator.ts",
  "apps/worker/index.ts",
  "apps/worker/fixtures.ts",
  "packages/core/impact.ts",
  "docs/mark-3/openapi.yaml",
  "docs/mark-3/reference.sql",
  "validation/mark-4/prepare_fixtures.py",
  "research/mark-6/replay-worker.mjs",
  "research/mark-6/controls.mjs",
  "package-lock.json",
];
const inputs = Object.fromEntries(
  files.map((path) => [
    path,
    createHash("sha256").update(readFileSync(path)).digest("hex"),
  ]),
);
const run = spawnSync(
  process.execPath,
  [
    "--import",
    "tsx",
    "--test",
    "--test-reporter=tap",
    "--test-concurrency=1",
    ...tests,
  ],
  { encoding: "utf8", timeout: 180000, windowsHide: true },
);
const tap = run.stdout ?? "";
const counts = Object.fromEntries(
  [...tap.matchAll(/^# (tests|pass|fail|cancelled|skipped|todo) (\d+)/gm)].map(
    ([, name, value]) => [name, Number(value)],
  ),
);
const passed =
  run.status === 0 &&
  counts.tests >= 18 &&
  counts.tests === counts.pass &&
  ["fail", "cancelled", "skipped", "todo"].every((k) => counts[k] === 0);
const result = {
  scope: "synthetic API and loopback workers",
  platform: process.platform,
  node: process.version,
  inputs,
  counts,
  passed,
};
writeFileSync(out, JSON.stringify(result, null, 2) + "\n", { flag: "wx" });
console.log({ out, counts, passed });
if (!passed) process.exitCode = 1;
