import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { authority } from "../packages/core/access.ts";
import { syncDirectory } from "../packages/core/directory.ts";
import { createStore } from "../packages/core/store.ts";
import { server } from "../apps/api/server.ts";
import { fixtures } from "../apps/worker/fixtures.ts";

const directory = {
  tenant: "org",
  complete: true,
  teams: [
    { id: "root", parents: [], repos: ["web"] },
    { id: "dev", parents: ["root"], repos: ["payments"] },
    { id: "ops", parents: ["dev"], repos: [] },
  ],
  users: [
    { id: "sam", teams: ["ops"] },
    { id: "lee", teams: ["root"] },
  ],
};
const sync = (a, n, d = directory) =>
  syncDirectory(a, "org", n, 1000, async () => d);
const issue = (a, id = "sam") => a.issue("org", id, 900);

test("inherited access disappears for all organization sessions during an evidence query across database handles", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ro-directory-"));
  const db = join(dir, "policy.db");
  const admin = authority(db, () => 1),
    access = authority(db, () => 1);
  const store = createStore();
  let app;
  try {
    await sync(admin, 1);
    const a = issue(access),
      b = issue(access, "lee");
    assert.deepEqual(access.resolve(a).repos, ["payments", "web"]);
    assert.deepEqual(access.resolve(b).repos, ["web"]);
    const snapshot = fixtures().get("baseline");
    const proof = snapshot.proof.find((p) => p.repository === "web");
    let revoke = false;
    app = server(new Map([["demo", snapshot]]), access.resolve, ["org"], {
      ...store,
      read(...args) {
        const data = store.read(...args);
        if (revoke)
          admin.apply({
            tenant: "org",
            epoch: 2,
            state: "removed",
            members: {},
            until: 1000,
          });
        return data;
      },
    });
    const read = (token, path = "current") =>
      app.inject({
        url: "/v1/workspaces/demo/generations/" + path,
        headers: { authorization: "Bearer " + token },
      });
    const link = (await read(a)).json().generation + "/evidence/" + proof.id;
    assert.equal((await read(a, link)).statusCode, 200);
    revoke = true;
    const response = await read(a, link);
    assert.equal(response.statusCode, 404);
    assert.ok(!response.body.includes(proof.path));
    for (const token of [a, b])
      assert.equal((await read(token)).statusCode, 401);
    revoke = false;
    await assert.rejects(sync(admin, 3), /transition/);
    admin.apply({
      tenant: "org",
      epoch: 3,
      state: "active",
      members: {},
      until: 1000,
    });
    await sync(admin, 4, {
      ...directory,
      teams: directory.teams.map((t) =>
        t.id === "dev" ? { ...t, parents: [] } : t,
      ),
    });
    const next = issue(access);
    assert.deepEqual(access.resolve(next).repos, ["payments"]);
    assert.equal((await read(next, link)).statusCode, 409);
    assert.equal((await read(a)).statusCode, 401);
  } finally {
    if (app) await app.close();
    else store.close();
    access.close();
    admin.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});

test("throttle, timeout, partial or ambiguous snapshots suspend access and late poll cannot restore it", async (t) => {
  const a = authority(":memory:", () => 1);
  t.after(() => a.close());
  let n = 0;
  for (const fetch of [
    async () => {
      throw Error("429");
    },
    () => new Promise(() => {}),
    ...[
      { complete: false },
      { tenant: "another" },
      { teams: [] },
      { teams: [...directory.teams, directory.teams[0]] },
      { users: [directory.users[0], directory.users[0]] },
      { teams: [{ id: "root", parents: ["root"], repos: [] }] },
    ].map((change) => async () => ({ ...directory, ...change })),
  ]) {
    await sync(a, ++n);
    const token = issue(a);
    await assert.rejects(
      syncDirectory(a, "org", ++n, 1000, fetch, 15),
      /suspended/,
    );
    assert.equal(a.resolve(token), undefined);
    assert.throws(() => issue(a));
  }
  let release;
  const late = syncDirectory(
    a,
    "org",
    ++n,
    1000,
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );
  await sync(a, ++n, { ...directory, users: [] });
  release(directory);
  await assert.rejects(late, /transition/);
  assert.throws(() => issue(a));
});

test("directory cannot lift a hold, removal or tombstone", async (t) => {
  for (const state of ["hold", "removed", "deleted"]) {
    const a = authority(":memory:", () => 1);
    t.after(() => a.close());
    a.apply({ tenant: "org", epoch: 1, state, until: 1000, members: {} });
    await assert.rejects(sync(a, 2), /transition/);
    await assert.rejects(
      sync(a, 3, { ...directory, complete: false }),
      /transition/,
    );
    assert.throws(() => issue(a));
  }
});
