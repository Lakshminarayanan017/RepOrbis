import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pin } from "../../apps/local/git.ts";
import { SnapshotQueue } from "../../apps/local/snapshot.ts";
import { publicTree } from "../../apps/api/tree.ts";

const [, , output, head = "HEAD"] = process.argv;
if (!output || process.env.REPORBIS_EXCLUDE)
  throw Error("Use a new report path with default exclusions");
const local = { id: "reporbis", root: "." };
const baseline = pin({ ...local, pin: head === "HEAD" ? undefined : head });
const history = baseline
  .git(["rev-list", "--first-parent", "--max-count=3", baseline.commit])
  .toString()
  .trim()
  .split("\n")
  .reverse();
const dir = mkdtempSync(join(tmpdir(), "ro-6a-"));
const started = performance.now();
const report = { node: process.version, history: [], synthetic: [] };
try {
  const file = join(dir, "inventory.sqlite");
  let last;
  for (const revision of history) {
    const selection = { ...local, pin: revision };
    let queue = new SnapshotQueue(file);
    let original;
    try {
      original = queue.run(selection);
    } finally {
      queue.close();
    }
    queue = new SnapshotQueue(file);
    try {
      const cached = queue.run(selection);
      assert.ok(cached.reused);
      assert.deepEqual(cached.report, original.report);
      const rebuilt = queue.run(selection, { clean: true });
      assert.deepEqual(rebuilt.report, original.report);
      const snapshot = original.report;
      const gitNames = baseline
        .git(["ls-tree", "-rz", "--name-only", revision])
        .toString()
        .split("\0")
        .filter(Boolean);
      assert.equal(
        gitNames.length,
        snapshot.files.length +
          Object.values(snapshot.skipped).reduce((a, b) => a + b, 0),
      );
      const names = new Set(gitNames);
      assert.ok(snapshot.files.every((f) => names.has(f.path)));
      if (last) {
        const diff = baseline
          .git([
            "diff-tree",
            "--no-renames",
            "-r",
            "--name-status",
            "-z",
            last.commit,
            revision,
          ])
          .toString()
          .split("\0");
        const prior = new Set(last.files.map((f) => f.path)),
          current = new Set(snapshot.files.map((f) => f.path));
        const counts = { added: 0, removed: 0, changed: 0 };
        for (let i = 0; i + 1 < diff.length; i += 2) {
          const path = diff[i + 1];
          if (!prior.has(path) && !current.has(path)) continue;
          if (!prior.has(path)) counts.added++;
          else if (!current.has(path)) counts.removed++;
          else counts.changed++;
        }
        assert.deepEqual(original.changes, counts);
      }
      report.history.push({
        revision,
        listed: snapshot.files.length,
        skipped: snapshot.skipped,
        roots: snapshot.layout.roots.length,
        members: snapshot.layout.roots.filter((r) => r.memberships.length)
          .length,
        manifestGaps: snapshot.layout.gaps.length,
        changes: original.changes,
        cleanAndReopenEqual: true,
        inventoryDigest: createHash("sha256")
          .update(JSON.stringify(snapshot))
          .digest("hex"),
      });
      last = snapshot;
    } finally {
      queue.close();
    }
  }
  for (const count of [5001, 25000, 27000]) {
    const root = "1".repeat(40),
      sub = "2".repeat(40);
    let calls = 0;
    const t = performance.now();
    const result = await publicTree(
      root,
      async (path) => {
        calls++;
        if (path.includes("?")) return { sha: root, truncated: true, tree: [] };
        if (path.endsWith(root))
          return {
            sha: root,
            truncated: false,
            tree: [{ type: "tree", mode: "040000", path: "src", sha: sub }],
          };
        return {
          sha: sub,
          truncated: false,
          tree: Array.from({ length: count }, (_, i) => ({
            sha: "3".repeat(40),
            mode: "100644",
            path: i + ".ts",
            type: "blob",
            size: 50,
          })),
        };
      },
      [],
      new AbortController().signal,
    );
    assert.equal(result.truncated, false);
    assert.equal(result.files.length, Math.min(count, 25000));
    assert.equal(result.files.length + result.skipped.limit, count);
    report.synthetic.push({
      count,
      calls,
      listed: result.files.length,
      overLimit: result.skipped.limit,
      elapsedMs: Math.round(performance.now() - t),
    });
  }
  report.elapsedMs = Math.round(performance.now() - started);
  writeFileSync(output, JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
  console.log(report);
} finally {
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
}
