import { readFileSync, writeFileSync, rmSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { SnapshotQueue } from "../../apps/local/snapshot.ts";
import { supervise } from "../../apps/local/supervisor.ts";
const initial = "60c4bfac1850f9944bf4f4e3d8ea273821f8c646",
  pending = "08cf689f13d147716be1819dbf0e901d06a91b1e";
const selection = { root: ".", id: "reporbis" };
if (!process.argv[2]) {
  const { file, mode } = JSON.parse(readFileSync(0, "utf8"));
  assert.equal(process.env.REPORBIS_TEST_SENTINEL, undefined);
  const queue = new SnapshotQueue(file);
  queue.run(
    { ...selection, pin: pending },
    {
      now: () => 1000,
      build() {
        if (mode === "timeout")
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60000);
        if (mode === "heap") {
          // Deliberately exceed only the disposable child's small V8 heap.
          const chunks = [];
          for (let i = 0; i < 96; i++) chunks.push(new Array(131072).fill(i));
          throw Error("Expected heap limit was not reached " + chunks.length);
        }
        if (mode === "output") {
          process.stdout.write("x".repeat(1024 * 1024));
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60000);
        }
        throw Error("Expected worker to stop");
      },
    },
  );
} else {
  if (process.env.REPORBIS_EXCLUDE) throw Error("Use default policy");
  const dir = mkdtempSync(join(tmpdir(), "ro-fault-"));
  process.env.REPORBIS_TEST_SENTINEL = "must-stay-in-parent";
  const results = [];
  try {
    for (const mode of ["timeout", "heap", "output"]) {
      const file = join(dir, mode + ".sqlite");
      const queue = new SnapshotQueue(file);
      try {
        const old = queue.run({ ...selection, pin: initial });
        const limits = {
          heapMiB: mode === "heap" ? 64 : 128,
          timeoutMs: mode === "timeout" ? 15000 : 45000,
          outputBytes: mode === "output" ? 16384 : 1048576,
        };
        let failure;
        try {
          supervise(
            fileURLToPath(import.meta.url),
            JSON.stringify({ file, mode }),
            limits,
          );
        } catch (e) {
          failure = e;
        }
        assert.ok(failure);
        if (mode === "heap")
          assert.match(
            failure.message,
            /heap out of memory|allocation failed/i,
          );
        else
          assert.equal(
            failure.code,
            mode === "timeout" ? "ETIMEDOUT" : "ENOBUFS",
          );
        const row = queue.db.prepare("SELECT * FROM jobs").get();
        assert.equal(row.revision, pending);
        assert.ok(row.token);
        assert.equal(row.published, initial);
        assert.deepEqual(JSON.parse(row.payload), old.report);
        assert.throws(
          () => queue.run(selection, { resume: true, now: () => 2000 }),
          /owns/,
        );
        const recovered = queue.run(selection, {
          resume: true,
          now: () => 122000,
        });
        assert.equal(recovered.report.commit, pending);
        assert.equal(recovered.attempts, 2);
        assert.deepEqual(
          recovered.report,
          queue.run({ ...selection, pin: pending }, { clean: true }).report,
        );
        assert.equal(
          queue.db.prepare("PRAGMA integrity_check").get().integrity_check,
          "ok",
        );
        results.push({
          mode,
          limits,
          observed: failure.code ?? "V8 heap out of memory",
          previousIntact: true,
          earlyRetryRejected: true,
          recoveredAttempt: 2,
          cleanParity: true,
          integrity: "ok",
        });
        console.log(mode, "passed");
      } finally {
        queue.close();
      }
    }
    writeFileSync(
      process.argv[2],
      JSON.stringify(
        {
          node: process.version,
          platform: process.platform,
          initial,
          pending,
          expiry: "simulated",
          results,
        },
        null,
        2,
      ) + "\n",
      { flag: "wx" },
    );
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}
