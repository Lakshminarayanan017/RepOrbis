import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../packages/core/store.ts";
import { ready, refresh } from "../apps/worker/scheduler.ts";
import { server } from "../apps/api/server.ts";
import type { Snapshot } from "../apps/worker/index.ts";

function scratch(t: { after: (fn: () => void) => void }) {
  const dir = mkdtempSync(join(tmpdir(), "reporbis-recovery-"));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
  return join(dir, "demo.sqlite");
}
const empty: Snapshot = {
  entities: [],
  edges: [],
  proof: [],
  pins: {},
  issues: [],
  profile: "empty",
};
test("two writers fence expired, replaced, duplicate and cancelled jobs", (t) => {
  const file = scratch(t);
  let time = 1;
  const a = createStore(file, () => time),
    b = createStore(file, () => time);
  try {
    const old = a.claim("a", "one", "v1", 10)!;
    assert.throws(() => b.claim("a", "one", "v1", 10), /busy/);
    time = 11;
    assert.throws(() => a.publish("a", "one", empty, 0, old), /Lost lease/);
    const next = b.claim("a", "one", "v1", 10)!;
    assert.equal(b.job("a", "one")!.attempts, 2);
    assert.throws(() => a.publish("a", "one", empty, 0, old), /Lost lease/);
    assert.throws(() => b.publish("a", "two", empty, 0, next), /scope/);
    assert.equal(b.publish("a", "one", empty, 0, next), 1);
    assert.equal(a.claim("a", "one", "v1", 10), undefined);
    assert.throws(() => b.publish("a", "one", empty, 0, next), /Stale/);
    const cancel = a.claim("a", "one", "v2", 10)!;
    assert.equal(a.release(cancel, "cancelled"), true);
    assert.throws(() => a.publish("a", "one", empty, 1, cancel), /Lost lease/);
    assert.equal(a.current("a", "one"), 1);
  } finally {
    a.close();
    b.close();
  }
});
test("an interrupted active pointer update leaves the old view and can be reclaimed", (t) => {
  const file = scratch(t);
  const first = createStore(file);
  first.publish("demo", "baseline", empty);
  first.close();
  const result = spawnSync(
    process.execPath,
    ["--import", "tsx", "tests/interrupt.ts", file],
    { encoding: "utf8", timeout: 30000 },
  );
  assert.equal(result.status, 77, result.stderr);
  const db = createStore(file, () => Date.now() + 180000);
  try {
    assert.equal(db.current("demo", "baseline"), 1);
    assert.deepEqual(db.read("demo", "baseline", 1), empty);
    assert.throws(() => db.read("demo", "baseline", 2), /Missing/);
    const lease = db.claim("demo", "baseline", "interrupt", 10000)!;
    assert.equal(db.publish("demo", "baseline", empty, 1, lease), 2);
  } finally {
    db.close();
  }
});
test("payload drift fails receipt verification after reopen", (t) => {
  const file = scratch(t);
  const a = createStore(file);
  a.publish("a", "one", empty);
  a.close();
  const sql = new DatabaseSync(file);
  sql.exec("UPDATE payload SET body='{}'");
  sql.close();
  const b = createStore(file);
  try {
    assert.throws(() => b.read("a", "one", 1), /receipt/);
  } finally {
    b.close();
  }
});
test("background indexing persists three views and warm startup skips unchanged work", async (t) => {
  const file = scratch(t);
  await refresh(file);
  const a = createStore(file);
  assert.ok(ready(a));
  const before = a.read("demo", "baseline", 1);
  assert.equal(before.edges.length, 3);
  a.close();
  await refresh(file);
  const b = createStore(file);
  assert.equal(b.current("demo", "baseline"), 1);
  assert.deepEqual(b.read("demo", "baseline", 1), before);
  await refresh(file, undefined, true);
  for (const profile of ["baseline", "edited", "unbound"])
    assert.equal(b.current("demo", profile), 2);
  assert.deepEqual(b.read("demo", "baseline", 2), before);
  assert.deepEqual(b.read("demo", "baseline", 1), before);
  const app = server(
    new Map(),
    () => ({
      tenant: "demo",
      actor: "owner",
      epoch: 1,
      repos: ["payments", "web", "decoy"],
    }),
    ["demo"],
    b,
  );
  try {
    const headers = { host: "127.0.0.1:4317" };
    const token = "test";
    const res = await app.inject({
      url: "/v1/workspaces/baseline/generations/current",
      headers: { ...headers, authorization: "Bearer " + token },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().freshness, "current");
  } finally {
    await app.close();
  }
});
