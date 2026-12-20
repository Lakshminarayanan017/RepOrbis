import { test } from "node:test";
import assert from "node:assert/strict";
import { layout, paths, type Review } from "../apps/web/src/topology.ts";
const edges = [
  ["web", "client"],
  ["client", "api"],
  ["api", "client"],
  ["web", "api"],
].map(([from, to]) => ({ from, to, pkg: to, ambiguous: false }));
test("cycles terminate and shortest reverse paths retain indirect callers", () => {
  assert.deepEqual([...paths("api", edges, true).keys()], ["client", "web"]);
  assert.deepEqual(paths("api", edges, true).get("web"), ["api", "web"]);
  assert.deepEqual(paths("api", edges.slice(0, 3), true).get("web"), [
    "api",
    "client",
    "web",
  ]);
  assert.equal(paths("web", edges, true).size, 0);
});
test("cycle members share a layer, isolates stay separate and all 12 nodes fit", () => {
  const results = [
    "web",
    "client",
    "api",
    ...Array.from({ length: 9 }, (_, i) => "other" + i),
  ].map((name) => ({
    name,
    sha: "",
    status: "",
    language: "",
    dependencies: [],
    packageName: "",
  }));
  for (const links of [edges, []]) {
    const graph = layout({ results, edges: links } satisfies Review);
    assert.equal(graph.pos.size, 12);
    assert.equal(
      new Set([...graph.pos.values()].map((p) => JSON.stringify(p))).size,
      12,
    );
    for (const p of graph.pos.values())
      assert.ok(
        p.x >= 110 &&
          p.x <= graph.width - 110 &&
          p.y >= 43 &&
          p.y <= graph.height - 43,
      );
    if (links.length)
      assert.equal(graph.pos.get("api")!.x, graph.pos.get("client")!.x);
  }
});
