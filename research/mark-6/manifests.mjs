import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { SnapshotQueue } from "../../apps/local/snapshot.ts";

const output = process.argv[2];
if (!output || process.env.REPORBIS_EXCLUDE)
  throw Error("Use a fresh report path and default exclusions");
const packages = JSON.parse(readFileSync("package-lock.json", "utf8")).packages;
const inputs = [],
  absent = [];
for (const [dir, info] of Object.entries(packages)) {
  if (
    !/^node_modules\/(?:@[\w.-]+\/)?[\w.-]+$/.test(dir) ||
    info.link ||
    !info.integrity
  )
    continue;
  const name = dir.slice("node_modules/".length);
  const path = dir + "/package.json";
  if (!existsSync(path)) {
    assert.ok(info.optional, name);
    absent.push(name);
    continue;
  }
  const body = readFileSync(path);
  const pkg = JSON.parse(body);
  assert.equal(pkg.version, info.version);
  assert.equal(pkg.name, name);
  inputs.push({
    name,
    version: info.version,
    digest: createHash("sha256").update(body).digest("hex"),
    body,
  });
}
assert.ok(inputs.length > 0);
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([k]) => !k.toUpperCase().startsWith("GIT_"),
  ),
);
Object.assign(env, {
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
  GIT_AUTHOR_DATE: "2026-12-22T00:00:00Z",
  GIT_COMMITTER_DATE: "2026-12-22T00:00:00Z",
});
const root = mkdtempSync(join(tmpdir(), "ro-manifests-"));
const git = (...args) =>
  execFileSync(
    "git",
    [
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "-c",
      "core.autocrlf=false",
      ...args,
    ],
    { cwd: root, env, windowsHide: true, stdio: "pipe" },
  );
const queue = new SnapshotQueue(":memory:");
const batches = [];
try {
  git("init", "-q", "--template=");
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({
      name: "fixture",
      workspaces: ["packages/*", "!packages/hold-*"],
    }),
  );
  const width = 40;
  for (let i = 0; i < inputs.length; i += width) {
    const batch = inputs.slice(i, i + width);
    if (i) git("rm", "-qr", "packages");
    const expected = new Map();
    for (const [index, item] of batch.entries()) {
      const member = index % 4 !== 0;
      const path = "packages/" + (member ? "app-" : "hold-") + (i + index);
      mkdirSync(join(root, path), { recursive: true });
      writeFileSync(join(root, path, "package.json"), item.body);
      expected.set(path, { member, name: item.name });
    }
    git("add", ".");
    git("commit", "-qm", "batch " + i);
    const { report, changes } = queue.run({ id: "fixture", root });
    assert.equal(report.layout.roots.length, 1 + batch.length);
    assert.equal(report.layout.skipped, 0);
    const gaps = report.layout.gaps;
    let members = 0;
    for (const r of report.layout.roots) {
      if (r.path === ".") continue;
      const label = expected.get(r.path);
      assert.equal(r.name, label.name);
      assert.deepEqual(r.memberships, label.member ? ["package.json"] : []);
      members += Number(label.member);
      expected.delete(r.path);
    }
    assert.equal(expected.size, 0);
    if (i)
      assert.deepEqual(changes, {
        added: batch.length,
        removed: width,
        changed: 0,
      });
    batches.push({
      commit: report.commit,
      count: batch.length,
      members,
      gaps,
      changes,
    });
  }
  const data = {
    count: inputs.length,
    batches,
    absentOptional: absent,
    inputs: inputs.map(({ body, ...rest }) => rest),
  };
  writeFileSync(output, JSON.stringify(data, null, 2) + "\n", { flag: "wx" });
  console.log({ count: data.count, batches });
} finally {
  queue.close();
  rmSync(root, { recursive: true, force: true, maxRetries: 3 });
}
