import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { SnapshotQueue } from "../../apps/local/snapshot.ts";
const output = process.argv[2];
if (!output || process.env.REPORBIS_EXCLUDE)
  throw Error("Use a new path and default policy");
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) => !key.toUpperCase().startsWith("GIT_"),
  ),
);
Object.assign(env, {
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
  GIT_AUTHOR_DATE: "2026-12-22T00:00:00Z",
  GIT_COMMITTER_DATE: "2026-12-22T00:00:00Z",
});
const root = mkdtempSync(join(tmpdir(), "ro-scale-"));
const run = (args, input) =>
  execFileSync(
    "git",
    [
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=test@example.invalid",
      ...args,
    ],
    {
      cwd: root,
      input,
      env,
      encoding: "utf8",
      windowsHide: true,
      stdio: "pipe",
      timeout: 60000,
    },
  ).trim();
const name = (i) => "service-" + String(i).padStart(4, "0");
const leaf = (i) =>
  "customer-account-event-handler-" + String(i).padStart(4, "0") + ".ts";
const tree = (n, line) =>
  run(["mktree"], Array.from({ length: n }, (_, i) => line(i) + "\n").join(""));
const db = join(root, "inventory-6a.sqlite");
let queue;
try {
  run(["init", "-q", "--template="]);
  const blob = run(["hash-object", "-w", "--stdin"], "export const value=1;\n");
  const subtree = tree(1000, (i) => "100644 blob " + blob + "\t" + leaf(i));
  const commit = (n) =>
    run([
      "commit-tree",
      tree(n, (i) => "040000 tree " + subtree + "\t" + name(i)),
      "-m",
      "scale",
    ]);
  const exact = commit(100),
    extra = commit(110),
    oversize = commit(270);
  const selection = { root, id: "scale", pin: exact };
  const listingBytes = execFileSync("git", ["ls-tree", "-rz", exact], {
    cwd: root,
    env,
    windowsHide: true,
    maxBuffer: 32 * 1024 * 1024,
    timeout: 60000,
  }).length;
  assert.ok(listingBytes > 8 * 1024 * 1024);
  const cli = spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "apps/local/inventory.ts",
      "scale@" + exact + "=" + root,
    ],
    {
      env: { ...env, REPORBIS_DATA_DIR: root },
      timeout: 150000,
      windowsHide: true,
      encoding: "utf8",
    },
  );
  assert.equal(cli.status, 0, cli.stderr);
  const published = JSON.parse(cli.stdout);
  assert.equal(published.count, 100000);
  queue = new SnapshotQueue(db);
  const samples = [];
  for (const pin of [exact, extra, exact, extra, exact]) {
    const start = performance.now();
    const result = queue.run({ ...selection, pin });
    const { report } = result;
    assert.equal(report.files.length, 100000);
    assert.deepEqual(report.skipped, {
      unsafe: 0,
      excluded: 0,
      limit: pin === extra ? 10000 : 0,
    });
    assert.equal(result.changes, undefined);
    for (const [i, f] of report.files.entries()) {
      assert.equal(f.path, name(Math.floor(i / 1000)) + "/" + leaf(i % 1000));
      assert.equal(f.sha, blob);
    }
    samples.push({
      pin,
      reused: result.reused,
      listed: report.files.length,
      overLimit: report.skipped.limit,
      elapsedMs: Math.round(performance.now() - start),
    });
  }
  assert.ok(samples[0].reused);
  assert.throws(
    () => queue.run({ ...selection, pin: oversize }),
    /entry limit exceeded/,
  );
  const row = queue.db
    .prepare("SELECT published,revision,token FROM jobs")
    .get();
  assert.equal(row.published, exact);
  assert.equal(row.revision, oversize);
  assert.equal(row.token, null);
  assert.ok(queue.run(selection).report.commit === exact);
  const data = {
    node: process.version,
    platform: process.platform,
    listingBytes,
    samples,
    supervisedInventory: true,
    oversizePaths: 270000,
    previousPublicationRetained: true,
    peakDriverRssKiB: process.resourceUsage().maxRSS,
  };
  writeFileSync(output, JSON.stringify(data, null, 2) + "\n", { flag: "wx" });
  console.log(data);
} finally {
  queue?.close();
  rmSync(root, { recursive: true, force: true, maxRetries: 3 });
}
