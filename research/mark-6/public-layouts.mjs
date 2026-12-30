import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { pin } from "../../apps/local/git.ts";
import { SnapshotQueue } from "../../apps/local/snapshot.ts";

// Independent Git oracle for the specific one-level workspace patterns below.
const cases = {
  react: {
    workspace: "package.json",
    folders: ["packages"],
    anchors: ["packages/react", "packages/react-dom", "packages/scheduler"],
  },
  vue: {
    workspace: "pnpm-workspace.yaml",
    folders: ["packages"],
    anchors: [
      "packages/shared",
      "packages/reactivity",
      "packages/runtime-core",
    ],
  },
  local: {
    workspace: "package.json",
    folders: ["apps", "packages"],
    anchors: ["apps/api", "apps/web"],
  },
};
const [output, example, root] = process.argv.slice(2);
if (
  !output ||
  !root ||
  !Object.hasOwn(cases, example) ||
  process.env.REPORBIS_EXCLUDE
)
  throw Error("Expected report, fixture name and public checkout");
const { workspace, folders, anchors } = cases[example];
const repo = pin({ id: example, root });
const selection = { id: example, root, pin: repo.commit };
const expected = repo
  .git(["ls-tree", "--name-only", "-rz", repo.commit])
  .toString("utf8")
  .split("\0")
  .filter((path) => {
    const parts = path.split("/");
    return (
      parts.length === 3 &&
      folders.includes(parts[0]) &&
      parts[2] === "package.json"
    );
  })
  .map((path) => path.slice(0, -13))
  .sort();
for (const path of anchors) assert.ok(expected.includes(path));
const queue = new SnapshotQueue(":memory:");
try {
  const { report } = queue.run(selection);
  assert.equal(report.commit, repo.commit);
  const actual = report.layout.roots
    .filter(
      (r) =>
        folders.includes(r.path.split("/")[0]) &&
        r.memberships.includes(workspace),
    )
    .map((r) => r.path)
    .sort();
  const missing = expected.filter((p) => !actual.includes(p)).length;
  const extra = actual.filter((p) => !expected.includes(p)).length;
  const replay = queue.run(selection);
  assert.ok(replay.reused);
  assert.deepEqual(replay.report, report);
  assert.deepEqual(queue.run(selection, { clean: true }).report, report);
  const result = {
    example,
    commit: repo.commit,
    expected: expected.length,
    observed: actual.length,
    missing,
    extra,
    manifestGaps: report.layout.gaps.length,
    skipped: report.layout.skipped,
    replay: true,
    clean: true,
    selectedMembershipsMatch: missing === 0 && extra === 0,
  };
  writeFileSync(output, JSON.stringify(result, null, 2) + "\n", { flag: "wx" });
  console.log(result);
  assert.deepEqual(actual, expected);
} finally {
  queue.close();
}
