import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { server } from "../apps/api/server.ts";
import { createStore } from "../packages/core/store.ts";
import { fixtures } from "../apps/worker/fixtures.ts";

const source = fixtures().get("baseline");
const grant = {
  tenant: "one",
  actor: "reader",
  epoch: 1,
  repos: ["web", "payments", "decoy"],
};
const request = (app, path, token = "one", workspace = "sample") =>
  app.inject({
    url: "/v1/workspaces/" + workspace + "/" + path,
    headers: { authorization: "Bearer " + token },
  });
const current = "generations/current";
const proof = source.proof.find((p) => p.repository === "web");
test("RO-104 issue-only and unrelated grants learn no workspace existence or generation", async (t) => {
  const app = server(
    new Map([["sample", source]]),
    (token) => ({ ...grant, repos: token === "issues" ? [] : ["external"] }),
    ["one"],
  );
  t.after(() => app.close());
  for (const token of ["issues", "other"]) {
    const present = await request(app, current, token);
    const absent = await request(app, current, token, "unknown");
    assert.equal(present.statusCode, 404);
    assert.equal(present.statusCode, absent.statusCode);
    assert.equal(present.json().code, absent.json().code);
    assert.equal(present.headers["cache-control"], "no-store");
  }
});
test("RO-105 hidden intermediaries leave the same visible generation and labels", async (t) => {
  const visible = structuredClone(source);
  visible.entities = visible.entities.filter(
    (n) => n.repository === "payments",
  );
  visible.proof = visible.proof.filter((p) => p.repository === "payments");
  visible.edges = visible.edges.filter((e) =>
    e.evidence.every((id) => visible.proof.some((p) => p.id === id)),
  );
  visible.issues = visible.issues.filter((id) => id === "payments");
  visible.pins = { payments: visible.pins.payments };
  const results = [];
  for (const world of [source, visible]) {
    const app = server(
      new Map([["sample", world]]),
      () => ({ ...grant, repos: ["payments"] }),
      ["one"],
    );
    t.after(() => app.close());
    const state = (await request(app, current)).json();
    const labels = await request(
      app,
      "generations/" + state.generation + "/labels",
    );
    assert.equal(labels.statusCode, 200);
    const target = labels.json().nodes.find((n) => n.field).id;
    const impact = await app.inject({
      method: "POST",
      url: "/v1/workspaces/sample/impact",
      headers: { authorization: "Bearer one" },
      payload: {
        target,
        generation: state.generation,
        environment: "prod",
        maxCrossings: 3,
        pageSize: 10,
      },
    });
    assert.equal(impact.statusCode, 200);
    results.push({ state, labels: labels.json(), impact: impact.json() });
  }
  assert.deepEqual(results[0], results[1]);
});
test("RO-106 and RO-117 identical commits across tenants cannot share evidence links or historical access", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "ro-access-"));
  const active = join(dir, "active.sqlite"),
    backup = join(dir, "restored.sqlite");
  const store = createStore(active);
  store.publish("one", "sample", source);
  store.publish("two", "sample", source);
  store.close();
  copyFileSync(active, backup);
  let allowed = true;
  const resolve = (token) => ({
    ...grant,
    tenant: token,
    repos: allowed ? grant.repos : ["payments"],
  });
  const app = server(new Map(), resolve, [], createStore(active));
  let restored;
  try {
    const generation = (await request(app, current)).json().generation;
    const link = "generations/" + generation + "/evidence/" + proof.id;
    const ok = await request(app, link);
    assert.equal(ok.statusCode, 200);
    assert.equal(ok.json().id, proof.id);
    const other = await request(app, link, "two");
    assert.equal(other.statusCode, 409);
    allowed = false;
    restored = server(new Map(), resolve, [], createStore(backup));
    for (const target of [app, restored]) {
      const stale = await request(target, link);
      assert.equal(stale.statusCode, 409);
      const fresh = (await request(target, current)).json().generation;
      const denied = await request(
        target,
        "generations/" + fresh + "/evidence/" + proof.id,
      );
      assert.equal(denied.statusCode, 404);
      for (const r of [stale, denied]) assert.ok(!r.body.includes(proof.path));
    }
  } finally {
    await app.close();
    await restored?.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});
