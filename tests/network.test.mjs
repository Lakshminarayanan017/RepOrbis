import test from "node:test";
import assert from "node:assert/strict";
import { extract } from "../apps/worker/code-map.mjs";
import { combine, workspaceImpact } from "../apps/web/src/workspace-graph.ts";
import { networkLayout } from "../apps/web/src/network-layout.ts";

const map = (text) => ({
  ...extract([{ path: "index.js", text }]),
  failed: [],
  skipped: { limit: 0 },
});
const provider = map(
  "import express from 'express'; const app=express(); app.post('/orders',()=>{});",
);
const consumer =
  map(`function checkout(){fetch('/orders',{method:'post',body:'private-data'});fetch('/orders')}
function shadow(fetch){fetch('/orders',{method:'POST'})}
fetch('/orders',{...opts});fetch('/orders',{method:verb});fetch('/orders?token=secret');
fetch('https://elsewhere.invalid/orders');fetch(path);fetch('/orders',{method:'POST',method:'PUT'});
fetch('//wrong');fetch('/../orders');fetch('/orders',options)`);
function build(...maps) {
  const results = maps.map((_, i) => ({ name: "org/repo" + i }));
  return combine(
    { results, edges: [] },
    new Map(results.map((r, i) => [r.name, maps[i]])),
  );
}
test("HTTP candidates match literal method and path, without propagating as calls", () => {
  assert.deepEqual(
    consumer.requests.map((r) => r.signature),
    ["POST /orders", "GET /orders"],
  );
  assert.ok(!JSON.stringify(consumer.requests).includes("private-data"));
  const g = build(consumer, provider);
  assert.equal(g.http.length, 1);
  assert.equal(g.unmatchedRequests, 1);
  assert.equal(g.nodes[g.http[0].from].name, "checkout");
  assert.equal(g.nodes[g.http[0].to].name, "POST /orders");
  assert.equal(workspaceImpact(g, g.http[0].to).rows.length, 0);
  const clash = build(consumer, provider, provider);
  assert.equal(clash.http.length, 0);
  assert.equal(clash.ambiguousRequests, 1);
});
test("layout is deterministic and keeps IDs local to their repository", () => {
  const g = build(consumer, provider);
  const layout = networkLayout(g);
  assert.deepEqual(layout.points, networkLayout(g).points);
  assert.equal(layout.regions.length, 2);
  for (const region of layout.regions)
    for (const i of region.ids) {
      assert.equal(g.nodes[i].repo.name, region.name);
      assert.ok(Number.isFinite(layout.points[i].x + layout.points[i].y));
    }
});

test("parameter routes match one nonempty segment and suppress overlaps", () => {
  const app = (path) =>
    map(
      "import express from 'express'; const app=express(); app.get('" +
        path +
        "',()=>{});",
    );
  const request = map(
    "fetch('/orders/42');fetch('/orders/');fetch('/orders/42/status');fetch('/orders/42',{method:'POST'})",
  );
  const p = app("/orders/:id");
  const graph = build(request, p);
  assert.equal(graph.http.length, 1);
  assert.equal(graph.unmatchedRequests, 3);
  for (const other of [app("/orders/42"), app("/orders/:orderId")]) {
    const clash = build(request, p, other);
    assert.equal(clash.http.length, 0);
    assert.equal(clash.ambiguousRequests, 1);
  }
});
