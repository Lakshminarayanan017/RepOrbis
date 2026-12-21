import test from "node:test";
import assert from "node:assert/strict";
import { traceImpact } from "../apps/web/src/impact.ts";

const graph = (size: number, file = false) => ({
  nodes: Array.from({ length: size }, (_, id) => ({
    id,
    file: id + ".ts",
    name: "f" + id,
    line: 1,
    kind: file ? "file" : "function",
  })),
  edges: Array.from({ length: size - 1 }, (_, i) => ({
    from: i + 1,
    to: i,
    kind: file ? "imports" : "calls",
    line: i + 10,
  })),
});
test("static paths beat shortcuts, candidates propagate, cycles and duplicates terminate", () => {
  const m = graph(6);
  m.edges.splice(3, 1);
  m.edges.push(
    { from: 0, to: 2, kind: "calls", line: 3 },
    m.edges[0],
    { from: 3, to: 0, kind: "call candidate", line: 20 },
    { from: 4, to: 3, kind: "call candidate", line: 21 },
    { from: 5, to: 0, kind: "defines", line: 22 },
  );
  const t = traceImpact(m, 0);
  assert.deepEqual(
    t.rows.map((x) => [x.id, x.distance, x.candidate]),
    [
      [1, 1, false],
      [2, 2, false],
      [4, 2, true],
      [3, 3, false],
      [5, 3, true],
    ],
  );
  assert.deepEqual(
    t.path(3).map((e) => e.line),
    [12, 11, 10],
  );
  assert.deepEqual(
    t.path(5).map((e) => e.line),
    [14, 21, 20],
  );
  assert.deepEqual(t.path(0), []);
});
test("file impact follows only incoming imports and require candidates", () => {
  const m = graph(5, true);
  m.edges[1].kind = "require candidate";
  m.edges[3].kind = "calls";
  m.edges.push({ from: 4, to: 1, kind: "handler candidate", line: 6 });
  const t = traceImpact(m, 1);
  assert.deepEqual(t.rows, [
    { id: 2, distance: 1, candidate: true },
    { id: 3, distance: 2, candidate: true },
  ]);
  assert.deepEqual(traceImpact(m, 4).rows, []);
});
test("long paths remain iterative at the graph node limit", () => {
  const t = traceImpact(graph(6500), 0);
  assert.equal(t.rows.length, 6499);
  assert.equal(t.path(6499).length, 6499);
});
