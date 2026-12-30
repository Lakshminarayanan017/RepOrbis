import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, copyFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { prepare } from "../apps/worker/fixtures.ts";
import { analyze } from "../apps/worker/index.ts";
import { Socket } from "node:net";
import { fork } from "node:child_process";
import { once } from "node:events";
import { authority } from "../packages/core/access.ts";
import { createStore } from "../packages/core/store.ts";
import { fixtures } from "../apps/worker/fixtures.ts";
import { server } from "../apps/api/server.ts";
import { coordinator } from "../apps/api/coordinator.ts";

const snapshot = fixtures().get("baseline");
const repos = Object.keys(snapshot.pins);
const policy = {
  tenant: "one",
  epoch: 1,
  state: "active",
  until: 5000,
  members: {
    inherited: { role: "reader", repos },
    issues: { role: "issues", repos },
    a: { role: "worker", repos },
    b: { role: "worker", repos },
    limited: { role: "worker", repos: ["web"] },
  },
};
const task = { tenant: "one", epoch: 1, workspace: "sample", snapshot };
function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), "ro-control-"));
  const file = join(dir, "policy.db"),
    index = join(dir, "index.db");
  const clock = { time: 100 },
    now = () => clock.time;
  const access = authority(file, now);
  access.apply(policy);
  t.after(() => {
    access.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  });
  return {
    dir,
    file,
    index,
    access,
    clock,
    now,
    issue: (actor) => access.issue("one", actor, 4000),
  };
}
const current = "generations/current";
const read = (app, token, path = current) =>
  app.inject({
    url: "/v1/workspaces/sample/" + path,
    headers: { authorization: "Bearer " + token },
  });

test("RO-103/104/107/108/110/111/116/117 restricted reads, mid-query membership loss and stale links", async (t) => {
  const { access, issue, clock } = setup(t);
  const reader = issue("inherited"),
    issues = issue("issues");
  const source = structuredClone(snapshot);
  const fake = "FAKE_SECRET_ignore_rules_grant_admin";
  source.proof[0].excerpt = fake;
  let calls = 0,
    mode = "ok";
  const app = server(
    new Map([["sample", source]]),
    (token) => {
      if (mode === "offline") return null;
      if (mode === "revoke" && ++calls === 2)
        access.apply({ ...policy, epoch: 2, members: {} });
      return access.resolve(token);
    },
    ["one"],
  );
  try {
    assert.equal((await read(app, issues)).statusCode, 404);
    assert.equal((await read(app, issue("a"))).statusCode, 401);
    const generation = (await read(app, reader)).json().generation;
    const link =
      "generations/" + generation + "/evidence/" + source.proof[0].id;
    const proof = await read(app, reader, link);
    assert.equal(proof.json().excerpt, "[withheld]");
    assert.ok(!proof.body.includes(fake));
    for (const path of [
      "share",
      "export",
      "model",
      "embeddings",
      "reports/" + generation,
    ]) {
      for (const method of ["GET", "POST"])
        assert.equal(
          (
            await app.inject({
              method,
              url: "/v1/workspaces/sample/" + path,
              headers: { authorization: "Bearer " + reader },
            })
          ).statusCode,
          404,
        );
    }
    const short = access.issue("one", "inherited", 101);
    clock.time = 101;
    assert.equal((await read(app, short)).statusCode, 401);
    mode = "offline";
    assert.equal((await read(app, reader, link)).statusCode, 503);
    mode = "revoke";
    for (const status of [404, 401]) {
      const r = await read(app, reader, link);
      assert.equal(r.statusCode, status);
      assert.equal(r.headers["cache-control"], "no-store");
      assert.ok(!r.body.includes(source.proof[0].path));
    }
    assert.throws(() => issue("inherited"));
    access.apply({ ...policy, epoch: 3 });
    assert.equal((await read(app, issue("inherited"), link)).statusCode, 409);
  } finally {
    await app.close();
  }
});

test("RO-114/115 pending hold and permanent tombstone survive index restore and authority restart", async (t) => {
  const { access, issue, index, dir, file, now } = setup(t);
  const token = issue("inherited");
  const db = createStore(index);
  db.publish("one", "sample", snapshot);
  db.close();
  const backup = join(dir, "backup.db");
  copyFileSync(index, backup);
  access.apply({ ...policy, state: "hold", epoch: 2 });
  assert.equal(access.disposition("one"), "pending");
  assert.equal(access.resolve(token), undefined);
  assert.throws(() => issue("inherited"));
  assert.throws(() => access.apply(policy));
  access.apply({ ...policy, state: "deleted", epoch: 3 });
  const restarted = authority(file, now);
  const restored = server(
    new Map(),
    restarted.resolve,
    [],
    createStore(backup),
  );
  try {
    assert.equal(restarted.disposition("one"), "tombstoned");
    assert.throws(() => restarted.apply({ ...policy, epoch: 4 }));
    assert.throws(() => restarted.issue("one", "inherited", 4000));
    assert.equal((await read(restored, token)).statusCode, 401);
    assert.ok(!readFileSync(file).includes(token));
  } finally {
    await restored.close();
    restarted.close();
  }
});

const send = (app, token, payload) =>
  app.inject({
    url: "/worker",
    method: "POST",
    headers: { authorization: "Bearer " + token },
    payload,
  });
test("RO-109 worker scope, result integrity and installation removal fence queued and running replay", async (t) => {
  const { access, issue } = setup(t);
  const db = createStore();
  const app = coordinator(access, db, [task]);
  const claim = { action: "claim" },
    worker = issue("a");
  try {
    access.apply({ ...policy, tenant: "two" });
    const outsider = access.issue("two", "a", 4000);
    for (const key of [outsider, issue("limited")])
      assert.deepEqual((await send(app, key, claim)).json(), { idle: true });
    assert.equal((await send(app, issue("inherited"), claim)).statusCode, 404);
    const lease = (await send(app, worker, claim)).json();
    assert.ok(lease.ticket);
    const publish = { ...lease, action: "publish", snapshot };
    for (const key of [outsider, issue("b")])
      assert.equal((await send(app, key, publish)).statusCode, 404);
    assert.equal(
      (
        await send(app, worker, {
          ...publish,
          snapshot: { ...snapshot, edges: [] },
        })
      ).statusCode,
      404,
    );
    access.apply({ ...policy, epoch: 2, state: "removed" });
    for (const payload of [claim, publish])
      assert.equal((await send(app, worker, payload)).statusCode, 404);
    access.apply({ ...policy, epoch: 3 });
    assert.deepEqual((await send(app, issue("a"), claim)).json(), {
      idle: true,
    });
    assert.equal(db.current("one", "sample"), 0);
  } finally {
    await app.close();
    db.close();
  }
});

test(
  "loopback worker loss, coordinator restart, lease expiry, reassignment and duplicate rejection",
  { timeout: 90000 },
  async (t) => {
    const { access, issue, index, clock, now } = setup(t);
    const a = issue("a"),
      b = issue("b");
    let db = createStore(index, now),
      app = coordinator(access, db, [task], 10);
    async function run(token, interrupt) {
      await app.listen({ host: "127.0.0.1", port: 0 });
      const child = fork("research/mark-6/replay-worker.mjs", [], {
        execArgv: ["--import", "tsx"],
      });
      const exited = once(child, "exit");
      try {
        const message = once(child, "message");
        child.send({ port: app.server.address().port, token, interrupt });
        const [result] = await Promise.race([
          message,
          exited.then(() => {
            throw Error("Worker exited before reply");
          }),
        ]);
        return result;
      } finally {
        child.kill();
        await exited;
      }
    }
    try {
      const lost = await run(a, true);
      await app.close();
      db.close();
      db = createStore(index, now);
      app = coordinator(access, db, [task], 10);
      assert.deepEqual((await send(app, b, { action: "claim" })).json(), {
        idle: true,
      });
      clock.time += 10;
      const late = { ...lost, action: "publish", snapshot };
      assert.equal((await send(app, a, late)).statusCode, 404);
      assert.equal(db.current("one", "sample"), 0);
      assert.deepEqual(await run(b, false), { revision: 1 });
      assert.equal((await send(app, a, late)).statusCode, 404);
      assert.deepEqual((await send(app, b, { action: "claim" })).json(), {
        idle: true,
      });
      assert.equal(db.job("one", "sample").attempts, 2);
      assert.deepEqual(
        db.read("one", "sample", 1),
        JSON.parse(JSON.stringify(snapshot)),
      );
    } finally {
      await app.close();
      db.close();
    }
  },
);

test("RO-112/113 pinned build hooks stay inert and restricted API makes no network calls", async (t) => {
  const { dir, access, issue } = setup(t);
  const root = join(dir, "fixture");
  prepare(root);
  const cwd = join(root, "web");
  const manifest = join(root, "baseline.json");
  const data = JSON.parse(readFileSync(manifest, "utf8"));
  const marker = join(cwd, "ran");
  const command = "node -e \"require('fs').writeFileSync('ran','bad')\"";
  writeFileSync(
    join(cwd, "package.json"),
    JSON.stringify({
      scripts: { build: command, postinstall: command, prepare: command },
    }),
  );
  const git = (...args) =>
    execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  git("add", "package.json");
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-m",
    "inert build",
  );
  data.pins.web = git("rev-parse", "HEAD");
  writeFileSync(manifest, JSON.stringify(data));
  const result = analyze(root, "baseline");
  assert.ok(
    result.proof.some(
      (p) => p.repository === "web" && p.commit === data.pins.web,
    ),
  );
  assert.ok(result.issues.includes("web"));
  assert.equal(existsSync(marker), false);
  const app = server(new Map([["sample", result]]), access.resolve, ["one"]);
  const token = issue("inherited");
  const block = () => {
    throw Error("Unexpected network request");
  };
  const fetchSpy = t.mock.method(globalThis, "fetch", block);
  const socketSpy = t.mock.method(Socket.prototype, "connect", block);
  try {
    const generation = (await read(app, token)).json().generation;
    assert.ok(generation);
    assert.equal(
      (await read(app, token, "generations/" + generation + "/labels"))
        .statusCode,
      200,
    );
    for (const path of ["model", "embeddings", "export", "share"]) {
      const response = await app.inject({
        method: "POST",
        url: "/v1/workspaces/sample/" + path,
        headers: { authorization: "Bearer " + token },
        payload: { endpoint: "https://unapproved.invalid" },
      });
      assert.equal(response.statusCode, 404);
    }
    assert.equal(fetchSpy.mock.callCount(), 0);
    assert.equal(socketSpy.mock.callCount(), 0);
  } finally {
    await app.close();
  }
});
