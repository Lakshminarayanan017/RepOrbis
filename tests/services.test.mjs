import test from "node:test";
import assert from "node:assert/strict";
import { contracts } from "../apps/worker/contracts.mjs";
import { extract } from "../apps/worker/code-map.mjs";
import { combine } from "../apps/web/src/workspace-graph.ts";
import {
  handlerEvidence,
  serviceIndex,
  status,
} from "../apps/web/src/service-index.ts";
const spec = {
  path: "openapi.yaml",
  text: `openapi: 3.0.3
info: {title: Accounts}
paths:
  /accounts/{id}:
    get:
      operationId: getAccount
      description: secret-example
  /status:
    get: {}
  /moved:
    $ref: 'https://example.invalid/not-read'
`,
};
test("OpenAPI scalar extraction, JSON input and unsupported references", () => {
  const data = contracts([
    spec,
    {
      path: "openapi.json",
      text: JSON.stringify({
        openapi: "3.1.1",
        paths: { "/ping": { post: {} } },
      }),
    },
  ]);
  assert.equal(data.specs[0].skipped, 1);
  assert.deepEqual(data.specs[0].operations[0], {
    method: "GET",
    path: "/accounts/{id}",
    operationId: "getAccount",
    line: 5,
  });
  assert.equal(data.specs[1].operations[0].method, "POST");
  assert.ok(!JSON.stringify(data).includes("secret-example"));
  assert.ok(!JSON.stringify(data).includes("example.invalid"));
});
test("malformed, duplicate or unsupported declarations are not silently accepted", () => {
  for (const text of [
    "paths: []",
    "openapi: 2.0.0\npaths: {}",
    "openapi: 3.0.0\npaths: {}\npaths: {}",
    "openapi: 3.1.0\npaths: [",
  ]) {
    assert.equal(contracts([{ ...spec, text }]).rejected.length, 1);
  }
});
const src = `import {PrismaClient as Client} from '@prisma/client';
import express from 'express';
const db=new Client();const app=express();
function find(){return db.account.findUnique({where:{id:1}})}
function audit(){db.audit.create({data:{}})}
function load(){find();audit();load()}
function shadow(db){db.account.delete()}
function unrelated(){db.other.findMany()}
app.get('/accounts/:key',load);
app.post('/manual',audit);`;
function build(text, docs) {
  const map = {
    ...extract([{ path: "main.ts", text }], ["main.ts"], docs),
    failed: [],
    skipped: { limit: 0 },
  };
  const graph = combine(
    { results: [{ name: "shop/users" }], edges: [] },
    new Map([["shop/users", map]]),
  );
  return { graph, rows: serviceIndex(graph).rows };
}
test("templated declaration pairs to one route and traverses only reachable Prisma sites", () => {
  const { graph, rows } = build(src, [spec]);
  assert.deepEqual(rows.map(status), ["Paired", "Contract only", "Route only"]);
  assert.equal(graph.database.length, 3);
  const evidence = handlerEvidence(graph, rows[0]);
  assert.deepEqual(
    evidence.sites.map((s) => [s.action, s.model, s.line]),
    [
      ["read", "account", 4],
      ["write", "audit", 5],
    ],
  );
  assert.deepEqual(
    evidence.sites[0].path.map((id) => graph.nodes[id].name),
    ["load", "find"],
  );
});
test("colliding route shapes or competing specs withhold handler evidence", () => {
  for (const { graph, rows } of [
    build(src + "app.get('/accounts/:other',load);", [spec]),
    build(src, [spec, { ...spec, path: "v2/openapi.yaml" }]),
  ]) {
    assert.equal(status(rows[0]), "Ambiguous");
    assert.deepEqual(handlerEvidence(graph, rows[0]).sites, []);
  }
});
test("a same-named method on another library is not a Prisma site", () => {
  const { graph } = build(src.replace("@prisma/client", "local-client"), []);
  assert.deepEqual(graph.database, []);
});

test("handler evidence includes six hops and reports a truncated seventh", () => {
  const chain = Array.from(
    { length: 7 },
    (_, i) =>
      "function step" +
      i +
      "(){" +
      (i >= 5 ? "db.account.count();" : "") +
      (i < 6 ? "step" + (i + 1) + "();" : "") +
      "}",
  ).join("\n");
  const { graph, rows } = build(
    src.replace("find();audit();load()", "step0()") + "\n" + chain,
    [spec],
  );
  const evidence = handlerEvidence(graph, rows[0]);
  assert.equal(evidence.limited, true);
  assert.equal(evidence.sites.length, 1);
  assert.equal(evidence.sites[0].path.length, 7);
  assert.equal(graph.nodes[evidence.sites[0].caller].name, "step5");
});

test("operation limits apply independently to each contract", () => {
  const paths = Object.fromEntries(
    Array.from({ length: 252 }, (_, i) => ["/item" + i, { get: {} }]),
  );
  const text = JSON.stringify({ openapi: "3.1.0", paths });
  const data = contracts(
    ["a", "b"].map((name) => ({
      path: name + "/openapi.json",
      text,
    })),
  );
  assert.deepEqual(
    data.specs.map((s) => s.operations.length),
    [250, 250],
  );
  assert.equal(data.omitted, 4);
});
