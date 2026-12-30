import { backup } from "node:sqlite";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { SnapshotQueue, snapshot } from "../../apps/local/snapshot.ts";

const first = "60c4bfac1850f9944bf4f4e3d8ea273821f8c646",
  pending = "08cf689f13d147716be1819dbf0e901d06a91b1e";
const selection = { root: ".", id: "reporbis" };
if (process.argv[2] === "--child") {
  const queue = new SnapshotQueue(process.argv[3]);
  queue.run(
    { ...selection, pin: pending },
    {
      now: () => 1000,
      build(repo, rules) {
        snapshot(repo, rules);
        process.exit(77);
      },
    },
  );
  process.exit(1);
}
const output = process.argv[2];
if (!output || process.env.REPORBIS_EXCLUDE)
  throw Error("Use a fresh output file and the default exclusion policy");
const dir = mkdtempSync(join(tmpdir(), "ro-crash-"));
const file = join(dir, "state.sqlite");
let queue;
try {
  queue = new SnapshotQueue(file);
  const old = queue.run({ ...selection, pin: first });
  queue.close();
  queue = undefined;
  const child = spawnSync(
    process.execPath,
    ["--import", "tsx", fileURLToPath(import.meta.url), "--child", file],
    { timeout: 60000, windowsHide: true },
  );
  assert.equal(child.status, 77, child.stderr?.toString());
  queue = new SnapshotQueue(file);
  let recovery;
  if (process.argv[3] === "--restore") {
    const restored = join(dir, "restored.sqlite");
    const pages = await backup(queue.db, restored);
    assert.ok(pages > 0);
    queue.close();
    queue = new SnapshotQueue(restored);
    assert.equal(
      queue.db.prepare("PRAGMA integrity_check").get().integrity_check,
      "ok",
    );
    recovery = {
      backupPages: pages,
      restoredIntegrity: "ok",
      originalUnchanged: true,
    };
  }
  const saved = queue.db.prepare("SELECT * FROM jobs").get();
  assert.equal(saved.published, first);
  assert.equal(saved.revision, pending);
  assert.deepEqual(JSON.parse(saved.payload), old.report);
  assert.throws(
    () => queue.run(selection, { resume: true, now: () => 2000 }),
    /owns/,
  );
  const recovered = queue.run(selection, { resume: true, now: () => 122000 });
  assert.equal(recovered.report.commit, pending);
  assert.equal(recovered.attempts, 2);
  const clean = queue.run({ ...selection, pin: pending }, { clean: true });
  assert.deepEqual(clean.report, recovered.report);
  if (recovery) {
    queue.close();
    queue = new SnapshotQueue(file);
    assert.deepEqual(queue.db.prepare("SELECT * FROM jobs").get(), saved);
  }
  const result = {
    ...recovery,
    childExit: child.status,
    previous: saved.published,
    interrupted: saved.revision,
    recovered: recovered.report.commit,
    previousPayloadIntact: true,
    expiryClock: "simulated",
    earlyResumeRejected: true,
    attempt: recovered.attempts,
    cleanParity: true,
  };
  writeFileSync(output, JSON.stringify(result, null, 2) + "\n", { flag: "wx" });
  console.log(result);
} finally {
  queue?.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
}
