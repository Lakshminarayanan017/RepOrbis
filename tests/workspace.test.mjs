import test from "node:test";
import assert from "node:assert/strict";
import { npmPins } from "../apps/api/package-evidence.ts";
import { combine, workspaceImpact } from "../apps/web/src/workspace-graph.ts";
import { extract } from "../apps/worker/code-map.mjs";

test("lock evidence accepts npm v2 and v3 root entries only", () => {
  const names = new Set(["@shop/pay"]);
  for (const version of [2, 3]) {
    const data = {
      lockfileVersion: version,
      packages: {
        "": { dependencies: { "@shop/pay": "^1" } },
        "node_modules/@shop/pay": { version: "1.2.0" },
      },
    };
    const read = () => npmPins(JSON.stringify(data), names)["@shop/pay"];
    assert.equal(read(), "1.2.0");
    for (const item of [
      { version: "1.2.0", link: true },
      { version: "1.2.0", name: "other" },
      { version: "file:local" },
      { version: "2.0.0" },
    ]) {
      data.packages["node_modules/@shop/pay"] = item;
      assert.equal(read(), undefined);
    }
  }
  for (const raw of ["{", "null", '{"lockfileVersion":1}'])
    assert.deepEqual(Object.keys(npmPins(raw, names)), []);
});

test("distinct repository IDs, two package boundaries and a cycle retain uncertain paths", () => {
  const results = ["payments", "checkout", "storefront"].map((name) => ({
    name,
    evidence: { version: "1.1.0", entry: "index.js" },
  }));
  const edges = [
    ["checkout", "payments"],
    ["storefront", "checkout"],
    ["payments", "storefront"],
  ].map(([from, to]) => ({
    from,
    to,
    pkg: to,
    compatibility: "compatible",
    ambiguous: false,
  }));
  const maps = new Map(
    edges.map((e) => [
      e.from,
      {
        ...extract([
          {
            path: "index.js",
            text:
              "import {run as remote} from '" +
              e.to +
              "'; export function run(){remote()} function local(){run()}",
          },
        ]),
        failed: [],
        skipped: { limit: 0 },
        pins: { [e.to]: "1.1.0" },
      },
    ]),
  );
  const graph = combine({ results, edges }, maps);
  const root = graph.targets[0],
    impact = workspaceImpact(graph, root);
  assert.equal(graph.crossings, 3);
  assert.equal(impact.rows.length, 5);
  const other = impact.rows.find(
    (r) =>
      graph.nodes[r.id].repo.name === "storefront" &&
      graph.nodes[r.id].name === "local",
  );
  assert.equal(other.candidate, true);
  assert.deepEqual(
    impact.path(other.id).map((e) => e.pkg),
    [undefined, "checkout", "payments"],
  );
  assert.equal(impact.path(other.id)[2].pin, "1.1.0");
  maps.get("checkout").pins.payments = "1.0.0";
  const next = combine({ results, edges }, maps);
  assert.equal(next.conflicts, 1);
  assert.equal(next.crossings, 2);
  assert.equal(workspaceImpact(next, root).rows.length, 1);
});
