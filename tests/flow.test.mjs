import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { extract } from "../apps/worker/code-map.mjs";
import { combine } from "../apps/web/src/workspace-graph.ts";
import { flowIndex } from "../apps/web/src/flow-index.ts";
import sample from "../apps/web/src/shop-example.json" with { type: "json" };

function shop() {
  return combine(sample, new Map(sample.maps));
}
function id(g, name) {
  return g.nodes.find((n) => n.name === name).id;
}
test("HTTP cycles terminate and paths retain caller lines across repository offsets", () => {
  const g = shop(),
    start = id(g, "POST /api/storefront/browseCatalog");
  const trace = flowIndex(g),
    t = trace(start);
  assert.equal(t.repos, 4);
  assert.equal(t.count, 32);
  assert.equal(t.destinations.filter((d) => d.kind === "Write").length, 4);
  const read = t.destinations.find((d) => d.label === "payment.findMany");
  assert.equal(read.line, 8);
  const path = t.path(read.id);
  assert.equal(path.length, 10);
  assert.deepEqual(
    path
      .filter((e) => e.kind === "HTTP candidate")
      .map((e) => [g.nodes[e.from].repo.name, e.line]),
    [
      ["shop/storefront", 12],
      ["shop/checkout", 13],
    ],
  );
  assert.equal(trace(start, false).count, 1);
  assert.equal(
    trace(id(g, "authorizeCard"), false).destinations.filter(
      (d) => d.kind === "Read",
    ).length,
    1,
  );
});
test("package candidates preserve evidence and can be disabled", () => {
  const g = shop(),
    trace = flowIndex(g);
  const start = id(g, "buyNow"),
    end = id(g, "charge");
  assert.deepEqual(
    trace(start)
      .path(end)
      .map((e) => e.pkg),
    ["checkout", "payments"],
  );
  assert.equal(trace(start, false).count, 1);
});
test("ambiguous and missing routes retain the exact caller without inventing a path", () => {
  const data = structuredClone(sample);
  const m = data.maps[2][1],
    request = m.requests[0];
  m.requests.push({ ...request, signature: "GET /missing", line: 72 });
  const n = data.maps[0][1];
  n.nodes.push({
    id: n.nodes.length,
    name: request.signature,
    kind: "route",
    file: "other.js",
    line: 1,
  });
  const g = combine(data, new Map(data.maps)),
    start = id(g, "sendBrowseCatalog");
  const t = flowIndex(g)(start);
  assert.equal(t.count, 1);
  assert.deepEqual(
    t.destinations.map((d) => [d.id, d.line, d.reason]),
    [
      [start, 12, "Multiple matching routes"],
      [start, 72, "No matching route"],
    ],
  );
});
test("competing declarations withhold service transitions", () => {
  const g = shop();
  g.specs.push({ ...g.specs[0], file: "other.yaml" });
  const trace = flowIndex(g);
  for (const name of ["sendPrepareCart", "POST /api/payments/authorizeCard"]) {
    const t = trace(id(g, name));
    assert.equal(t.count, 1);
    assert.equal(t.destinations[0].reason, "Ambiguous service");
  }
});
test("500-node budget reports truncation only for unseen targets", () => {
  const g = shop();
  g.nodes = Array.from({ length: 501 }, (_, id) => ({ ...g.nodes[1], id }));
  g.structural = [];
  g.http = [];
  g.events = { groups: [], links: [], gaps: [], skipped: 0 };
  g.database = [];
  g.specs = [];
  g.edges = Array.from({ length: 499 }, (_, from) => ({
    from,
    to: from + 1,
    line: 1,
    kind: "calls",
  }));
  g.edges.push({ from: 499, to: 0, line: 1, kind: "calls" });
  assert.equal(flowIndex(g)(0).limited, false);
  g.edges.push({ from: 499, to: 500, line: 1, kind: "calls" });
  const t = flowIndex(g)(0);
  assert.equal(t.limited, true);
  assert.equal(t.count, 500);
  assert.equal(t.path(499).length, 499);
});
test("installed semver source links valid to parse at the actual call site", () => {
  const files = ["functions/valid.js", "functions/parse.js"].map((path) => ({
    path,
    text: readFileSync("node_modules/semver/" + path, "utf8"),
  }));
  const map = { ...extract(files), failed: [], skipped: { limit: 0 } };
  const g = combine(
    { results: [{ name: "npm/node-semver" }], edges: [] },
    new Map([["npm/node-semver", map]]),
  );
  const t = flowIndex(g)(id(g, "valid"));
  assert.equal(t.path(id(g, "parse"))[0].line, 5);
});
