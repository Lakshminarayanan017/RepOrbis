import { test, after } from "node:test";
import assert from "node:assert/strict";
import { fixtures } from "../apps/worker/fixtures.ts";
import { createStore } from "../packages/core/store.ts";
import { server } from "../apps/api/server.ts";
import { report } from "../packages/core/impact.ts";
import { readFileSync } from "node:fs";

const inputs = fixtures();
const baseline = inputs.get("baseline")!;
const target = baseline.entities.find((n) => n.repository === "payments")!.id;
test("a second consumer and a cycle paginate once per entry and bind continuation to request", async () => {
  const s = structuredClone(baseline);
  const caller = s.entities.find((n) => n.entry)!;
  const link = s.edges.find((e) => e.source === caller.id)!;
  s.entities.push({ ...caller, id: "second", label: "second" });
  s.edges.push(
    { ...link, source: "second" },
    { ...link, source: link.target!, target: caller.id },
  );
  const local = server(new Map([["multi", s]]), () => owner, ["shop"]);
  try {
    const headers = { authorization: "Bearer owner" };
    const generation = (
      await local.inject({
        url: "/v1/workspaces/multi/generations/current",
        headers,
      })
    ).json().generation;
    const post = (pageSize: number, cursor?: string) =>
      local.inject({
        method: "POST",
        url: "/v1/workspaces/multi/impact",
        headers,
        payload: {
          target,
          generation,
          environment: "prod",
          maxCrossings: 3,
          pageSize,
          cursor,
        },
      });
    const first = (await post(1)).json();
    assert.ok(first.cursor);
    assert.equal((await post(2, first.cursor)).statusCode, 409);
    const last = (await post(1, first.cursor)).json();
    assert.equal(last.cursor, undefined);
    assert.deepEqual(
      [...first.findings, ...last.findings],
      (await post(2)).json().findings,
    );
    assert.equal(
      new Set([first.findings[0].consumer, last.findings[0].consumer]).size,
      2,
    );
  } finally {
    await local.close();
  }
});
const oracle = JSON.parse(
  readFileSync("validation/mark-3/example.json", "utf8"),
);
const owner = {
  actor: "owner",
  tenant: "shop",
  epoch: 1,
  repos: ["web", "decoy", "payments"],
};
const viewer = { ...owner, actor: "viewer", repos: ["payments"] };
let remaining = 0;
const app = server(
  inputs,
  (key) =>
    key === "owner"
      ? owner
      : key === "viewer"
        ? viewer
        : key === "throttled"
          ? null
          : key === "revoked"
            ? remaining-- > 0
              ? owner
              : undefined
            : undefined,
  ["shop"],
);
after(() => app.close());
const request = (url: string, key = "owner", payload?: object) =>
  app.inject({
    method: payload ? "POST" : "GET",
    url: "/v1/workspaces/baseline/" + url,
    headers: { authorization: "Bearer " + key },
    payload,
  });
async function generation(key = "owner") {
  return (await request("generations/current", key)).json().generation;
}
test("baseline resolves the declared provider and preserves an independent ambiguous read", async () => {
  const g = await generation();
  const { matches } = (
    await request("generations/" + g + "/symbols?name=amount_cents")
  ).json();
  assert.equal(matches.length, 2);
  const result = (
    await request("impact", "owner", {
      ...oracle.request,
      generation: g,
      target,
    })
  ).json();
  const map = new Map<string, string>([[g, "g1"]]);
  for (const n of baseline.entities)
    map.set(n.id, n.id === target ? "amount" : n.label);
  for (const e of oracle.evidence) {
    const proof = baseline.proof.find((p) => p.repository === e.repository)!;
    map.set(proof.id, e.id);
    const actual = (
      await request("generations/" + g + "/evidence/" + proof.id)
    ).json();
    assert.deepEqual(actual, {
      ...e,
      id: proof.id,
      commit: baseline.pins[e.repository],
    });
  }
  assert.deepEqual(
    JSON.parse(JSON.stringify(result, (_, v) => map.get(v) ?? v)),
    oracle.page,
  );
});
test("route collision, removed read and missing mapping never confirm consumers", () => {
  const other = baseline.entities.find((n) => n.repository === "decoy")!;
  assert.equal(report(baseline, other.id, 3).findings.length, 0);
  for (const key of ["edited", "unbound"]) {
    const r = report(inputs.get(key)!, target, 3);
    assert.equal(r.findings.length, 0);
    assert.ok(r.reasons.includes("ambiguous"));
  }
  assert.ok(report(baseline, target, 0).reasons.includes("depth"));
});
test("hidden consumer cannot change visible findings or reveal evidence", async () => {
  const g = await generation("viewer");
  const result = (
    await request("impact", "viewer", {
      ...oracle.request,
      generation: g,
      target,
    })
  ).json();
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.reasons, []);
  const url = "generations/" + g + "/evidence/";
  const hidden = await request(
    url + baseline.proof.find((e) => e.repository === "web")!.id,
    "viewer",
  );
  const absent = await request(url + "absent", "viewer");
  assert.equal(hidden.statusCode, 404);
  assert.equal(hidden.json().code, absent.json().code);
});
test("unknown permissions, revocation, invalid parameters and stale views fail closed", async () => {
  const body = { ...oracle.request, generation: await generation(), target };
  assert.equal((await request("impact", "throttled", body)).statusCode, 503);
  remaining = 2;
  assert.equal((await request("impact", "revoked", body)).statusCode, 404);
  assert.equal((await request("impact", "viewer", body)).statusCode, 409);
  assert.equal(
    (await request("impact", "owner", { ...body, tenant: "shop" })).statusCode,
    400,
  );
  assert.equal(
    (await request("impact", "owner", { ...body, cursor: "invalid" }))
      .statusCode,
    409,
  );
});
test("publication is tenant scoped, rejects a stale writer and rolls back invalid proofs", () => {
  const db = createStore();
  try {
    db.publish("a", "one", baseline);
    db.publish("b", "one", inputs.get("edited")!);
    assert.throws(() => db.publish("a", "one", baseline), /Stale/);
    const bad = structuredClone(baseline);
    bad.edges[0].evidence = [];
    assert.throws(() => db.publish("a", "one", bad, 1), /Missing proof/);
    const mixed = structuredClone(baseline);
    mixed.proof[0].commit = "0".repeat(40);
    assert.throws(() => db.publish("a", "one", mixed, 1), /Mixed/);
    assert.equal(db.current("a", "one"), 1);
    assert.deepEqual(db.read("a", "one", 1), baseline);
    assert.notDeepEqual(db.read("a", "one", 1), db.read("b", "one", 1));
    db.publish("a", "one", inputs.get("edited")!, 1);
    assert.equal(db.current("a", "one"), 2);
    assert.deepEqual(db.read("a", "one", 1), baseline);
  } finally {
    db.close();
  }
});
