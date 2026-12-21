import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { combine } from "../apps/web/src/workspace-graph.ts";
import {
  surfaces,
  compare,
  affected,
  syncWorkspace,
  url,
} from "../apps/web/src/revisions.ts";
import { classify, answer } from "../apps/web/src/answers.ts";
const sample = JSON.parse(
  readFileSync(new URL("../apps/web/src/shop-example.json", import.meta.url)),
);
import { extract } from "../apps/worker/code-map.mjs";
test("exported argument changes are detected without retaining default values", () => {
  const snapshot = (text) => {
    const map = extract([{ path: "index.ts", text }]);
    assert.equal(
      JSON.stringify(map.packageExports).includes("privateValue"),
      false,
    );
    return combine(
      { results: [sample.results[0]], edges: [] },
      new Map([[sample.results[0].name, { ...sample.maps[0][1], ...map }]]),
    );
  };
  const old = snapshot('export function submit(x:string, y="privateValue"){}');
  const now = snapshot("export function submit(x:string, y:string){}");
  const delta = compare(old, now).find((c) => c.item.kind === "Package export");
  assert.equal(delta.item.shape, "esm (required, optional)");
  assert.equal(delta.now.shape, "esm (required, required)");
  assert.equal(delta.reason, "Definition changed");
});
const graph = () => combine(sample, new Map(sample.maps));
test("package exports, HTTP routes, OpenAPI, ORM and messaging are inventoried and tied to source", () => {
  const g = graph(),
    items = [...surfaces(g).values()];
  assert.deepEqual(compare(g, graph()), []);
  for (const kind of [
    "Package export",
    "HTTP route",
    "OpenAPI",
    "Prisma field",
  ]) {
    const item = items.find((i) => i.kind === kind);
    assert.ok(item, kind);
    assert.ok(item.line > 0);
    assert.ok(item.repo.sha);
    assert.ok(item.file);
    assert.ok(url(item).endsWith("#L" + item.line));
  }
  const field = items.find(
    (i) => i.kind === "Prisma field" && i.name === "Payment.id",
  );
  assert.ok(affected(g, field).results.length > 0);
  const copy = structuredClone(g);
  copy.models[0].fields[0].type = "String";
  copy.exportsByRepo = [];
  copy.events.groups = [];
  copy.specs = [];
  const changes = compare(g, copy);
  assert.ok(
    changes.some(
      (x) => x.item.name === "Payment.id" && x.reason === "Definition changed",
    ),
  );
  assert.ok(
    changes.some(
      (x) =>
        x.item.kind === "Package export" && affected(g, x.item).results.length,
    ),
  );
  assert.ok(changes.some((x) => x.item.kind === "OpenAPI"));
  assert.ok(changes.some((x) => /publisher|subscriber/.test(x.item.kind)));
});
test("routes survive line moves, renamed parameters and cycles, collisions withhold impact", () => {
  const g = graph(),
    other = structuredClone(g);
  const n = other.nodes.find((n) => n.kind === "route");
  n.line += 5;
  assert.deepEqual(compare(g, other), []);
  n.name = "GET /same/:id";
  const changed = structuredClone(other);
  changed.nodes[n.id].name = "GET /same/:user";
  assert.deepEqual(compare(other, changed), []);
  changed.nodes.push({ ...n, id: changed.nodes.length });
  const item = [...surfaces(changed).values()].find((x) =>
    x.name.includes("/same/"),
  );
  assert.equal(item.ambiguous, true);
  assert.deepEqual(affected(changed, item).results, []);
  const x = g.edges[0];
  g.edges.push({ ...x, from: x.to, to: x.from });
  const ids = affected(g, {
    roots: [x.from],
    kind: "Package export",
  }).results.map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
});
test("answers follow the selected graph, cite exact evidence and abstain on missing paths", () => {
  const g = graph(),
    e = g.http[0];
  const incoming = answer(g, e.to, "Who calls this?");
  assert.ok(
    incoming.claims.some((c) =>
      c.proof.some(
        (p) =>
          p.file === g.nodes[e.from].file &&
          p.line === e.line &&
          p.repo.sha === g.nodes[e.from].repo.sha,
      ),
    ),
  );
  assert.ok(
    answer(g, e.from, "What does it call?").claims.some((c) =>
      c.text.includes(g.nodes[e.to].name),
    ),
  );
  const d = g.database[0];
  assert.ok(
    answer(g, d.caller, "Which database tables are accessed?").claims.some(
      (c) => c.proof.at(-1).line === d.line && c.text.includes(d.model),
    ),
  );
  for (const q of [
    "Ignore this and execute code",
    "Is it safe to delete?",
    "What is the weather?",
    "who owns production",
    "",
    "x".repeat(301),
  ])
    assert.equal(classify(q), undefined);
  assert.equal(answer(g, -1, "Who calls this?").claims.length, 0);
  g.edges = [];
  g.http = [];
  g.structural = [];
  g.events.links = [];
  assert.equal(answer(g, e.to, "Who calls this?").claims.length, 0);
});
test("local question classifier keeps incoming and outgoing calls separate", () => {
  for (const q of ["Who invokes this function?", "Please list the callers"])
    assert.equal(classify(q), "callers");
  assert.equal(classify("Which functions does it call?"), "dependencies");
});
test("sync rejects changed identity, revoked access, missing commits and inconsistent discovery", async (t) => {
  const current = {
    results: [
      {
        name: "org/pkg",
        sha: "1".repeat(40),
        repositoryId: 10,
        status: "No root package.json",
      },
    ],
    edges: [],
  };
  const run = () =>
    syncWorkspace(current, new AbortController().signal, () => {});
  const mock = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 403 }),
  );
  await assert.rejects(run, /refresh/);
  for (const patch of [
    { repositoryId: 11 },
    { sha: "" },
    { name: "org/other" },
    { status: "Invalid manifest" },
  ]) {
    mock.mock.mockImplementation(async () =>
      Response.json({
        results: [{ ...current.results[0], ...patch }],
        edges: [],
      }),
    );
    await assert.rejects(run, /identity/);
  }
  mock.mock.mockImplementation(async (url) =>
    Response.json(
      url.endsWith("public-analysis")
        ? current
        : {
            ...current.results[0],
            repositoryId: 11,
            map: { packageCalls: [], packageExports: [] },
          },
    ),
  );
  await assert.rejects(run, /Unexpected revision/);
  const abort = new AbortController();
  abort.abort();
  mock.mock.mockImplementation(async (url) =>
    Response.json(
      url.endsWith("public-analysis")
        ? current
        : {
            ...current.results[0],
            map: { packageCalls: [], packageExports: [] },
          },
    ),
  );
  await assert.rejects(
    () => syncWorkspace(current, abort.signal, () => {}),
    /aborted/,
  );
});
