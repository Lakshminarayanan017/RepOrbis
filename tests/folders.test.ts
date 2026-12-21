import test from "node:test";
import assert from "node:assert/strict";
import type { CodeMap } from "../apps/api/discovery.ts";
import { positions } from "../apps/web/src/code-layout.ts";

test("folder layout keeps file and symbol positions bounded and reproducible", () => {
  for (const count of [0, 1, 12, 192]) {
    const files = Array.from({ length: count }, (_, id) => ({
      id,
      kind: "file",
      file: "src/" + (id % 8 === 0 ? "" : "pkg" + id + "/") + "a" + id + ".ts",
    }));
    const nodes = [
      ...files,
      ...files.map((f) => ({ ...f, kind: "function", id: f.id + count })),
    ];
    const map = { nodes, edges: [] } as unknown as CodeMap;
    const result = positions(map, true);
    assert.deepEqual(positions(map, true), result);
    assert.equal(result.order.length, count);
    assert.equal(new Set(result.regions.flatMap((b) => b.files)).size, count);
    for (const box of result.regions) {
      for (const i of box.files)
        for (const id of [i, i + count]) {
          const { x, y } = result.points[id];
          assert.ok(
            x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h,
          );
        }
    }
  }
});
