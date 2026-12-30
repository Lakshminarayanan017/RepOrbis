import { test } from "node:test";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { bundleWorker, containerArgs } from "../apps/local/container.ts";
import { runtimeEnvironment } from "../apps/local/supervisor.ts";

test("local-only container launch mounts two read-only inputs and requires a pinned image", () => {
  const id = "sha256:" + "a".repeat(64),
    worker = join(tmpdir(), "worker.cjs");
  const args = containerArgs(".", worker, id);
  for (const flag of [
    "--network=none",
    "--cap-drop=ALL",
    "--read-only",
    "--security-opt=no-new-privileges",
    "--pull=never",
    "--user=65534:65534",
    "--memory=768m",
    "--pids-limit=64",
    "--cpus=1",
    id,
  ])
    assert.ok(args.includes(flag));
  const mounts = args.filter((a) => a.startsWith("type=bind"));
  assert.equal(mounts.length, 2);
  assert.ok(
    mounts.every((m) => m.endsWith(",readonly,bind-recursive=disabled")),
  );
  assert.ok(mounts[0].includes(".git,target=/repo/.git,"));
  assert.throws(() => containerArgs(".", worker, "latest"), /image/);
  assert.throws(() => containerArgs(".", worker + ",rw", id), /path/);
  assert.deepEqual(
    Object.keys(runtimeEnvironment()).filter((k) =>
      /TOKEN|SECRET|PASSWORD|GIT_|NODE_OPTIONS/i.test(k),
    ),
    [],
  );
});
test("standalone inventory bundle processes a pinned repository from a separate directory", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "ro-bundle-"));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
  const file = join(dir, "worker.cjs");
  bundleWorker(file);
  const pin = "08cf689f13d147716be1819dbf0e901d06a91b1e";
  const result = spawnSync(process.execPath, [file], {
    cwd: dir,
    windowsHide: true,
    encoding: "utf8",
    timeout: 60000,
    env: runtimeEnvironment(),
    input: JSON.stringify({
      root: { id: "reporbis", root: process.cwd(), pin },
      database: ":memory:",
      options: { clean: true, files: false },
    }),
  });
  assert.equal(result.status, 0, result.stderr);
  const [revision, line] = result.stdout.trim().split("\n");
  assert.equal(revision, pin);
  const report = JSON.parse(line);
  assert.equal(report.commit, pin);
  assert.equal(report.count, 292);
});
