import test from "node:test";
import assert from "node:assert/strict";
import { schemaFacts } from "../apps/worker/schema.mjs";
import { combine } from "../apps/web/src/workspace-graph.ts";
import { modelIndex } from "../apps/web/src/model-index.ts";
import sample from "../apps/web/src/shop-example.json" with { type: "json" };

test("only bounded schema metadata survives extraction", () => {
  const data = schemaFacts([
    {
      path: "a.prisma",
      text: `datasource db {
 url = "discard-dsn"
}
// model Fake {
model User {
 id Int @id
 email String @default("discard-email")
 items Item[]
 @@map("users")
}
model Item {
 id Int @id
 user User? @relation(fields: [userId], references: [id])
 userId Int?
}`,
    },
  ]);
  assert.equal(data.gaps, 0);
  assert.equal(data.models.length, 2);
  assert.equal(data.models[0].table, "users");
  assert.equal(data.models[1].fields[1].relation, true);
  assert.equal(data.models[0].fields[2].arity, "[]");
  assert.ok(!JSON.stringify(data).includes("discard"));
});
test("incomplete and duplicate declarations cannot supply partial models", () => {
  for (const end of [
    "",
    "}\nmodel A {\n id Int\n}",
    " id String\n}",
    ' @@map(env("name"))\n}',
  ]) {
    const facts = schemaFacts([
      { path: "a.prisma", text: "model A {\n id Int\n" + end },
    ]);
    assert.equal(facts.gaps, 1);
    assert.deepEqual(facts.models, []);
  }
});
test("relationships stay local, mapped peers never merge access sites", () => {
  const g = combine(sample, new Map(sample.maps));
  const { inspect, unmatched } = modelIndex(g);
  assert.equal(unmatched, 0);
  const payment = inspect(g.models[0]);
  assert.equal(payment.sites.length, 8);
  assert.ok(payment.sites.every((s) => s.action === "read"));
  const audit = inspect(payment.fields[1].target);
  assert.equal(audit.peers.length, 3);
  assert.equal(audit.sites.length, 8);
  assert.ok(
    audit.sites.every(
      (s) =>
        s.action === "write" && g.nodes[s.caller].repo === g.models[0].repo,
    ),
  );
});
test("ambiguous or incomplete model coverage blocks access links", () => {
  for (const partial of [false, true]) {
    const data = structuredClone(sample),
      m = data.maps[0][1];
    if (partial) m.schemaFailed = ["other.prisma"];
    else m.schema.models.push({ ...m.schema.models[0], file: "second.prisma" });
    const g = combine(data, new Map(data.maps));
    const index = modelIndex(g);
    assert.equal(index.inspect(g.models[0]).withheld, true);
    assert.equal(index.inspect(g.models[0]).sites.length, 0);
    assert.equal(index.unmatched, partial ? 16 : 8);
  }
});

test("a literal consumer reaches the correct model via a parameterized API, unless another provider overlaps", async () => {
  const { extract } = await import("../apps/worker/code-map.mjs");
  const { flowIndex } = await import("../apps/web/src/flow-index.ts");
  function source(text, schemas = []) {
    return {
      ...extract([{ path: "main.ts", text }], ["main.ts"], [], schemas),
      failed: [],
      skipped: { limit: 0 },
    };
  }
  const repos = [
    { name: "lab/ui" },
    { name: "lab/api" },
    { name: "lab/other" },
  ];
  const client = source("function buy(){fetch('/orders/42')}");
  const api = source(
    `import express from 'express';import {PrismaClient} from '@prisma/client';
 const db=new PrismaClient(),app=express();
 function read(){db.order.findUnique({where:{id:42}})}
 app.get('/orders/:orderId',read)`,
    [{ path: "schema.prisma", text: "model Order {\n id Int @id\n}" }],
  );
  const maps = new Map([
    [repos[0].name, client],
    [repos[1].name, api],
  ]);
  const build = () => combine({ results: repos, edges: [] }, maps);
  const g = build(),
    start = g.nodes.find((n) => n.name === "buy").id;
  const [site] = modelIndex(g).inspect(g.models[0]).sites;
  assert.deepEqual(
    flowIndex(g)(start)
      .path(site.caller)
      .map((e) => e.kind),
    ["HTTP candidate", "handler candidate"],
  );
  maps.set(
    repos[2].name,
    source(
      "import express from 'express';const app=express();app.get('/orders/42',()=>{})",
    ),
  );
  const result = flowIndex(build())(start);
  assert.deepEqual(
    result.destinations.map((d) => d.kind),
    ["Gap"],
  );
});
