import { positions } from "../apps/web/src/code-layout.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { pythonGraph } from "../apps/api/python.ts";
import { combine, workspaceImpact } from "../apps/web/src/workspace-graph.ts";
import { flowIndex } from "../apps/web/src/flow-index.ts";
import { origin, pythonApp, urls } from "./python-fixture.mjs";
const parse = (files, paths = Object.keys(files)) =>
  pythonGraph(
    Object.entries(files).map(([path, text]) => ({ path, text })),
    paths,
  );
test("verified mixed graph and Python outline work without package manifests", async (t) => {
  const app = pythonApp();
  t.after(() => app.close());
  const request = async (payload, url = "/account/discovery") => {
    const res = await app.inject({
      method: "POST",
      url,
      headers: { origin },
      payload,
    });
    assert.equal(res.statusCode, 200);
    return res.json();
  };
  const review = await request({ urls }, "/account/public-analysis");
  const maps = new Map();
  for (const [i, r] of review.results.entries()) {
    const args = { url: urls[i], sha: r.sha };
    if (i) {
      const outline = await request({ ...args, path: "orders/api.py" });
      assert.deepEqual(outline.imports[1].candidates, ["orders/store.py"]);
      assert.equal(outline.symbols.find((s) => s.name === "get_order").line, 5);
    }
    const { map } = await request({ ...args, graph: true });
    assert.equal(map.pythonUnavailable, false);
    for (const folders of [false, true]) {
      const layout = positions(map, folders);
      assert.equal(layout.order.length, map.eligible);
      assert.ok(
        layout.points.every(
          (p) => Number.isFinite(p.x) && Number.isFinite(p.y),
        ),
      );
    }
    maps.set(r.name, map);
  }
  const g = combine(review, maps);
  const id = (name) => g.nodes.find((n) => n.name === name).id;
  assert.equal(g.partial, 0);
  assert.deepEqual(
    flowIndex(g)(id("fetchOrder"))
      .path(id("normalize"))
      .map((e) => e.kind),
    ["HTTP candidate", "handler candidate", "calls", "calls"],
  );
  assert.equal(workspaceImpact(g, id("normalize")).rows.length, 2);
  assert.equal(g.nodes[id("healthy")].file, "health.js");
});
test("ignores misleading strings, broken syntax, shadowing and ambiguous paths", async () => {
  const g = await parse({
    "app.py": `from helpers import run
def outer(run):
    run()
def other():
    run()
    run = 1
run()
raise RuntimeError("never-execute-me")
`,
    "helpers.py": "def run(): pass",
    "bad.py": "def !",
    "src/helpers.py": "def run(): pass",
  });
  assert.deepEqual(g.invalid, ["bad.py"]);
  assert.equal(
    g.edges.filter((e) => e.kind === "calls" || e.kind === "imports").length,
    0,
  );
  assert.ok(!JSON.stringify(g).includes("never-execute-me"));
});
test("Flask route aliases, verb lists, unsupported patterns and local shadow modules", async () => {
  const text = `from flask import Flask as Factory
api = Factory(__name__)
@api.route("/one/<item>", methods=["GET","PUT"])
def one(item): pass
@api.route("/two/<int:item>")
def two(item): pass
@api.get(path)
def three(): pass`;
  const g = await parse({ "app.py": text });
  assert.deepEqual(
    g.nodes.filter((n) => n.kind === "route").map((n) => n.name),
    ["GET /one/:item", "PUT /one/:item"],
  );
  const local = await parse({
    "app.py": text,
    "flask.py": "def Flask(name): pass",
  });
  assert.ok(!local.nodes.some((n) => n.kind === "route"));
});
test("nested functions are scoped and method dispatch stays tentative", async () => {
  const g = await parse({
    "a.py": `def caller():
    def inside(): pass
    inside()
inside()
class C:
    def run(self): self.helper()
    def helper(self): pass
    def other(self): helper()
`,
  });
  assert.deepEqual(
    g.edges.filter((e) => e.kind !== "defines").map((e) => [e.kind, e.line]),
    [
      ["calls", 3],
      ["call candidate", 6],
    ],
  );
});
test("missing interpreter preserves JS coverage, reports failed Python files and never caches a partial result", async (t) => {
  const app = pythonApp();
  t.after(() => app.close());
  const key = "REPORBIS_PYTHON",
    prior = process.env[key];
  const scan = async () =>
    (
      await app.inject({
        method: "POST",
        url: "/account/discovery",
        headers: { origin },
        payload: { url: urls[1], sha: "2".repeat(40), graph: true },
      })
    ).json();
  try {
    process.env[key] = "missing-reporbis-interpreter-for-test";
    const { map } = await scan();
    assert.equal(map.pythonUnavailable, true);
    assert.equal(map.failed.length, 3);
    assert.ok(map.nodes.some((n) => n.name === "healthy"));
  } finally {
    if (prior === undefined) delete process.env[key];
    else process.env[key] = prior;
  }
  const retry = await scan();
  assert.equal(retry.scan.hit, false);
  assert.equal(retry.map.pythonUnavailable, false);
});

test("lambda and comprehension scopes cannot inherit shadowed targets", async () => {
  const g = await parse({
    "a.py": `def item():pass
def outer(items):
    a=[item() for item in items]
    b=lambda item:item()
    c=lambda:item()
`,
  });
  assert.deepEqual(
    g.edges
      .filter((e) => e.kind === "calls")
      .map((e) => [g.nodes[e.from].kind, e.line]),
    [["callback", 5]],
  );
});
