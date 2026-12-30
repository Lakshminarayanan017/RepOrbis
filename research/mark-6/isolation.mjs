import { containerArgs, bundleWorker } from "../../apps/local/container.ts";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const output = process.argv[2],
  image = process.env.REPORBIS_INVENTORY_IMAGE;
if (!output || process.env.REPORBIS_EXCLUDE)
  throw Error("Use a fresh output file and default policy");
const dir = mkdtempSync(join(tmpdir(), "ro-controls-"));
const metrics = {
  node: process.version,
  platform: process.platform,
  status: "unverified",
};
try {
  const version = spawnSync("docker", ["--version"], {
    windowsHide: true,
    timeout: 5000,
  });
  if (version.status !== 0)
    throw Error(version.error?.code ?? "docker unavailable");
  if (!image) throw Error("approved local image required");
  const worker = join(dir, "probe.cjs");
  const command = containerArgs(".", worker, image);
  function run(input) {
    const r = spawnSync("docker", command, {
      input,
      windowsHide: true,
      timeout: 130000,
      encoding: "utf8",
      maxBuffer: 1024 * 1024,
    });
    if (r.status !== 0)
      throw Error(r.error?.code ?? "container startup or execution failed");
    return r.stdout;
  }
  writeFileSync(
    worker,
    `
const fs=require("node:fs"),os=require("node:os");
const read=p=>fs.readFileSync(p,"utf8").trim();
const mounts=read("/proc/self/mountinfo").split("\\n").map(line=>line.split(" "));
const status=read("/proc/self/status");
const ro=["/","/worker.cjs","/repo/.git"].every(path=>mounts.some(m=>m[4]===path&&m[5].split(",").includes("ro")));
console.log(JSON.stringify({uid:process.getuid(),interfaces:Object.keys(os.networkInterfaces()),readOnly:ro,
noPrivileges:/^NoNewPrivs:\\s+1$/m.test(status),noCapabilities:/^CapEff:\\s+0+$/m.test(status),
memory:read("/sys/fs/cgroup/memory.max"),swap:read("/sys/fs/cgroup/memory.swap.max"),pids:read("/sys/fs/cgroup/pids.max"),cpu:read("/sys/fs/cgroup/cpu.max")}));
`,
  );
  const state = JSON.parse(run(""));
  assert.equal(state.uid, 65534);
  assert.ok(state.interfaces.every((i) => i === "lo"));
  assert.ok(state.readOnly && state.noPrivileges && state.noCapabilities);
  assert.equal(Number(state.memory), 768 * 1024 * 1024);
  assert.equal(Number(state.swap), 0);
  assert.equal(Number(state.pids), 64);
  const [quota, period] = state.cpu.split(" ").map(Number);
  assert.ok(period > 0 && quota === period);
  metrics.controls = state;
  bundleWorker(worker);
  const pin = "08cf689f13d147716be1819dbf0e901d06a91b1e";
  const [revision, line] = run(
    JSON.stringify({
      root: { root: "/repo", id: "reporbis", pin },
      database: ":memory:",
      options: { clean: true, files: false },
    }),
  )
    .trim()
    .split("\n");
  assert.equal(revision, pin);
  assert.equal(JSON.parse(line).count, 292);
  metrics.status = "passed";
  metrics.listed = 292;
} catch (e) {
  metrics.reason =
    e.code === "ERR_ASSERTION"
      ? "runtime controls or inventory mismatch"
      : e.message;
  process.exitCode = 1;
} finally {
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
}
writeFileSync(output, JSON.stringify(metrics, null, 2) + "\n", { flag: "wx" });
console.log(metrics);
