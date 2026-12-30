import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pin } from "../../apps/local/git.ts";
import { SnapshotQueue } from "../../apps/local/snapshot.ts";
import { safePath, builtInExclusion } from "../../apps/worker/inventory.ts";

const [, , output, root] = process.argv;
if (!output || !root || process.env.REPORBIS_EXCLUDE)
  throw Error(
    "Supply a fresh output path and approved checkout with default exclusions",
  );
const selection = { root, id: "history" };
const repo = pin(selection);
const commits = repo
  .git(["rev-list", "--first-parent", "--max-count=2", repo.commit])
  .toString()
  .trim()
  .split("\n")
  .reverse();
assert.equal(commits.length, 2);
const dir = mkdtempSync(join(tmpdir(), "ro-history-"));
const file = join(dir, "db.sqlite");
const checks = [];
let queue, previous;
try {
  for (const revision of commits) {
    const expected = new Map();
    let excluded = 0,
      unsupported = 0;
    const raw = repo.git(["ls-tree", "-rz", "--full-tree", revision]);
    for (const line of new TextDecoder("utf-8", { fatal: true })
      .decode(raw)
      .split("\0")) {
      if (!line) continue;
      const tab = line.indexOf("\t");
      const [mode, kind, oid] = line.slice(0, tab).split(" ");
      const path = line.slice(tab + 1);
      if (
        kind !== "blob" ||
        !["100644", "100755"].includes(mode) ||
        !safePath(path)
      ) {
        unsupported++;
        continue;
      }
      if (builtInExclusion(path)) {
        excluded++;
        continue;
      }
      assert.ok(!expected.has(path));
      expected.set(path, oid);
    }
    queue = new SnapshotQueue(file);
    const selected = { ...selection, pin: revision };
    const started = performance.now();
    const { report, changes } = queue.run(selected);
    const elapsedMs = Math.round(performance.now() - started);
    assert.equal(report.commit, revision);
    assert.equal(report.skipped.limit, 0, "Incomplete inventory");
    assert.equal(report.skipped.excluded, excluded);
    assert.equal(report.skipped.unsafe, unsupported);
    assert.equal(report.files.length, expected.size);
    const actual = new Map(report.files.map((f) => [f.path, f.sha]));
    assert.deepEqual(actual, expected);
    if (previous) {
      let added = 0,
        changed = 0,
        removed = 0;
      for (const [path, oid] of expected) {
        if (!previous.has(path)) added++;
        else if (previous.get(path) !== oid) changed++;
      }
      for (const path of previous.keys()) if (!expected.has(path)) removed++;
      assert.deepEqual(changes, { added, changed, removed });
    }
    previous = expected;
    queue.close();
    queue = new SnapshotQueue(file);
    const replay = queue.run(selected);
    assert.ok(replay.reused);
    assert.deepEqual(replay.report, report);
    assert.deepEqual(queue.run(selected, { clean: true }).report, report);
    checks.push({
      revision,
      listed: expected.size,
      excluded,
      unsupported,
      elapsedMs,
      changes,
      reopenAndRebuildMatch: true,
      manifestGaps: report.layout.gaps.length,
      skippedManifests: report.layout.skipped,
    });
    queue.close();
    queue = undefined;
  }
  writeFileSync(
    output,
    JSON.stringify(
      { node: process.version, platform: process.platform, checks },
      null,
      2,
    ) + "\n",
    { flag: "wx" },
  );
  console.log(checks);
} finally {
  queue?.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}
