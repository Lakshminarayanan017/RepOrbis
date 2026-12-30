import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { setTimeout as wait } from "node:timers/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { SnapshotQueue } from "../../apps/local/snapshot.ts";

const { history } = JSON.parse(
  readFileSync(
    new URL(
      "../../validation/mark-6/history-20261221-03.json",
      import.meta.url,
    ),
    "utf8",
  ),
);
const workers = 4,
  cycles = process.argv.includes("--extended") ? 30 : 6;
const selection = { id: "reporbis", root: "." };
function verify(report, revision) {
  assert.equal(report.commit, revision);
  assert.equal(
    createHash("sha256").update(JSON.stringify(report)).digest("hex"),
    history.find((x) => x.revision === revision).inventoryDigest,
  );
}
async function worker(file, index) {
  const queue = new SnapshotQueue(file);
  let retries = 0;
  const commits = [];
  try {
    for (let i = 0; i < cycles; i++) {
      const revision = history[(index + i) % history.length].revision;
      for (let attempt = 0; ; attempt++) {
        try {
          const result = queue.run(
            { ...selection, pin: revision },
            { clean: true },
          );
          assert.equal(result.reused, false);
          verify(result.report, revision);
          commits.push(revision);
          break;
        } catch (e) {
          if (
            e.message !== "An inventory job already owns this root" ||
            attempt >= (cycles === 6 ? 60 : 240)
          )
            throw e;
          retries++;
          await wait(25 + index * 7);
        }
      }
    }
    return { index, retries, commits };
  } finally {
    queue.close();
  }
}
async function measure(output) {
  if (!output || process.env.REPORBIS_EXCLUDE)
    throw Error("Use a fresh output file and the default policy");
  const dir = mkdtempSync(join(tmpdir(), "ro-contention-"));
  const file = join(dir, "queue.sqlite");
  let queue;
  try {
    const started = Date.now();
    const completed = await Promise.allSettled(
      Array.from({ length: workers }, (_, index) =>
        promisify(execFile)(
          process.execPath,
          [
            "--import",
            "tsx",
            fileURLToPath(import.meta.url),
            "--child",
            file,
            String(index),
            ...(cycles === 6 ? [] : ["--extended"]),
          ],
          { timeout: cycles === 6 ? 180000 : 900000, windowsHide: true },
        ),
      ),
    );
    const results = completed.map((r) => {
      if (r.status === "rejected") throw r.reason;
      return JSON.parse(r.value.stdout);
    });
    const retries = results.reduce((sum, r) => sum + r.retries, 0);
    assert.ok(retries > 0, "No contention observed");
    const writes = results.flatMap((r) => r.commits).length;
    assert.equal(writes, workers * cycles);
    queue = new SnapshotQueue(file);
    const rows = queue.db.prepare("SELECT * FROM jobs").all();
    assert.equal(rows.length, 1);
    const [job] = rows;
    assert.equal(job.token, null);
    assert.equal(job.expires, null);
    assert.equal(job.revision, job.published);
    verify(JSON.parse(job.payload), job.published);
    const cached = queue.run({ ...selection, pin: job.published });
    assert.ok(cached.reused);
    verify(cached.report, job.published);
    assert.equal(
      queue.db.prepare("PRAGMA integrity_check").get().integrity_check,
      "ok",
    );
    const metrics = {
      node: process.version,
      platform: process.platform,
      workers,
      cycles,
      writes,
      retries,
      elapsedMs: Date.now() - started,
      final: job.published,
      integrity: "ok",
      cacheReused: true,
      allDigestsMatch: true,
      results,
    };
    writeFileSync(output, JSON.stringify(metrics, null, 2) + "\n", {
      flag: "wx",
    });
    console.log({ writes, retries });
  } finally {
    queue?.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}
if (process.argv[2] === "--child")
  console.log(
    JSON.stringify(await worker(process.argv[3], Number(process.argv[4]))),
  );
else await measure(process.argv[2]);
