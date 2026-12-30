import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  lstatSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  mkdtempSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { SnapshotQueue } from "../../apps/local/snapshot.ts";

const output = process.argv[2];
if (!output || process.env.REPORBIS_EXCLUDE)
  throw Error("Use a fresh output and default policy");
const { inputs } = JSON.parse(
  readFileSync("validation/mark-6/manifests-20261222-11.json", "utf8"),
);
const expected = new Map(),
  parts = [];
let bytes = 0;
function collect(base, path) {
  for (const entry of readdirSync(base, { withFileTypes: true })) {
    const source = join(base, entry.name),
      target = path + "/" + entry.name;
    if (entry.isDirectory() && entry.name !== "node_modules")
      collect(source, target);
    if (!entry.isFile() || !/\.(ts|js|mjs|cjs|json)$/.test(entry.name))
      continue;
    assert.ok(!/[\r\n"\\]/.test(target));
    const body = readFileSync(source);
    bytes += body.length;
    assert.ok(bytes <= 100 * 1024 * 1024);
    const sha = createHash("sha1")
      .update("blob " + body.length + "\0")
      .update(body)
      .digest("hex");
    expected.set(target, { sha, size: body.length });
    parts.push(
      Buffer.from("M 100644 inline " + target + "\ndata " + body.length + "\n"),
      body,
      Buffer.from("\n"),
    );
  }
}
for (const { name, version, digest } of inputs) {
  assert.match(name, /^(?:@[\w.-]+\/)?[\w.-]+$/);
  const base = join("node_modules", name);
  assert.ok(lstatSync(base).isDirectory());
  const manifest = readFileSync(join(base, "package.json"));
  assert.equal(createHash("sha256").update(manifest).digest("hex"), digest);
  assert.equal(JSON.parse(manifest).version, version);
  collect(base, "packages/" + name);
}
const root = mkdtempSync(join(tmpdir(), "ro-corpus-"));
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([k]) => !k.toUpperCase().startsWith("GIT_"),
  ),
);
Object.assign(env, {
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
});
function git(args, input) {
  return execFileSync("git", args, {
    cwd: root,
    env,
    windowsHide: true,
    stdio: "pipe",
    timeout: 90000,
    input,
  });
}
let queue;
try {
  git(["init", "-q", "--template=", "--object-format=sha1"]);
  git(
    ["fast-import", "--quiet"],
    Buffer.concat([
      Buffer.from(
        "commit refs/heads/corpus\ncommitter Fixture <test@example.invalid> 1797897600 +0000\ndata 6\ncorpus\n",
      ),
      ...parts,
      Buffer.from("\ndone\n"),
    ]),
  );
  queue = new SnapshotQueue(join(root, "state.sqlite"));
  const selection = { id: "packages", root, pin: "refs/heads/corpus" };
  const start = performance.now();
  const { report } = queue.run(selection);
  const elapsedMs = Math.round(performance.now() - start);
  const accepted = new Set();
  for (const file of report.files) {
    assert.deepEqual(
      { size: file.size, sha: file.sha },
      expected.get(file.path),
    );
    assert.ok(!accepted.has(file.path));
    accepted.add(file.path);
  }
  const omitted = [...expected.keys()].filter((p) => !accepted.has(p));
  assert.equal(report.skipped.unsafe, 0);
  assert.equal(report.skipped.limit, 0);
  assert.equal(report.skipped.excluded, omitted.length);
  for (const path of omitted)
    assert.match(
      path,
      /(^|\/)(dist|build|vendor|coverage|generated|out|target)(\/|$)|\.min\.js$|\.generated\./i,
    );
  assert.ok(queue.run(selection).reused);
  assert.deepEqual(queue.run(selection, { clean: true }).report, report);
  const data = {
    node: process.version,
    platform: process.platform,
    commit: report.commit,
    packages: inputs.length,
    bytes,
    paths: expected.size,
    listed: report.files.length,
    uniqueListedBlobs: new Set(report.files.map((f) => f.sha)).size,
    excluded: omitted.length,
    skippedManifests: report.layout.skipped,
    manifestGaps: report.layout.gaps.length,
    elapsedMs,
    cleanParity: true,
    allListedSizesAndIdsMatch: true,
  };
  writeFileSync(output, JSON.stringify(data, null, 2) + "\n", { flag: "wx" });
  console.log(data);
} finally {
  queue?.close();
  rmSync(root, { recursive: true, force: true, maxRetries: 5 });
}
