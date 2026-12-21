import { test } from "node:test";
import assert from "node:assert/strict";
import { javaGraph } from "../apps/api/java.ts";
import { origin, urls } from "./public-fixture.mjs";
import { javaApp, provider } from "./java-fixture.mjs";
import { combine, workspaceImpact } from "../apps/web/src/workspace-graph.ts";
import { flowIndex } from "../apps/web/src/flow-index.ts";
import { positions } from "../apps/web/src/code-layout.ts";

test("only unambiguous visible parent methods become inherited candidates", async () => {
  const source = {
    path: "Child.java",
    text: `
class Parent {
  protected void allowed() {}
  private void hidden() {}
  public void overloaded(int i) {}
  public void overridden() {}
}
class Child extends Parent {
  public void overloaded(int i) {}
  public void overloaded(String s) {}
  public void overridden() {}
  void run() { allowed(); hidden(); overloaded(1); overridden(); }
}`,
  };
  const graph = await javaGraph([source], [source.path]);
  assert.deepEqual(
    graph.edges
      .filter((e) => e.kind.startsWith("call"))
      .map((e) => [e.kind, graph.nodes[e.to].name]),
    [
      ["call candidate", "Parent.allowed"],
      ["calls", "Child.overridden"],
    ],
  );
});

test("mixed Spring provider resolves an implementation and a declared JPA method", async (t) => {
  const app = javaApp();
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
    const { map } = await request({ url: urls[i], sha: r.sha, graph: true });
    assert.equal(map.javaUnavailable, false);
    assert.equal(positions(map, true).order.length, map.eligible);
    maps.set(r.name, map);
  }
  const g = combine(review, maps);
  const id = (name) => g.nodes.find((n) => n.name === name).id;
  const start = id("fetchOrder"),
    end = id("OrderRepository.findByCode");
  const trace = flowIndex(g);
  const path = trace(start).path(end);
  assert.deepEqual(
    path.map((e) => [e.kind, g.nodes[e.to].role, e.line]),
    [
      ["HTTP candidate", "controller", 1],
      ["handler candidate", "controller", 9],
      ["call candidate", "service", 11],
      ["call candidate", "repository", 9],
    ],
  );
  assert.equal(trace(start, false).count, 1);
  assert.equal(workspaceImpact(g, end).rows.length, 2);
  assert.equal(g.partial, 0);
});

test("multiple service implementations, overloads, shadowed fields and dynamic mappings stay unlinked", async () => {
  const files = {
    ...provider,
    "billing/Other.java":
      "package billing; class Other implements Orders {public String lookup(String id){return id;}}",
    "sample/Test.java": `package sample;
 import org.springframework.web.bind.annotation.*;
 @RestController class Test {
  Worker worker;
  @GetMapping(PATH) void action(Object worker){worker.read(); work(3);}
  void work(String a){}
  void work(int a){}
  @RequestMapping(path="/write", method=RequestMethod.POST) void save(){worker.read();}
 }
 class Worker {void read(){String s="sensitive-body";}}`,
    "bad.java": "class Missing {",
    "shadow.java":
      '@RestController class Fake { @GetMapping("/fake") void fake(){} }',
  };
  const map = await javaGraph(
    Object.entries(files)
      .filter(([p]) => p.endsWith(".java"))
      .map(([path, text]) => ({ path, text })),
    Object.keys(files),
  );
  assert.deepEqual(map.invalid, ["bad.java"]);
  assert.deepEqual(
    map.nodes
      .filter((n) => n.kind === "route")
      .map((n) => n.name)
      .sort(),
    ["GET /orders/:id", "POST /write"],
  );
  assert.deepEqual(
    map.edges
      .filter((e) => e.kind.includes("call"))
      .map((e) => map.nodes[e.from].name)
      .sort(),
    ["OrderService.lookup", "Test.save"],
  );
  assert.ok(!JSON.stringify(map).includes("sensitive-body"));
});
test("unavailable JDK preserves JavaScript results and exposes incomplete scan", async (t) => {
  const app = javaApp();
  t.after(() => app.close());
  const old = process.env.REPORBIS_JAVA;
  try {
    process.env.REPORBIS_JAVA = "missing-java-command-for-test";
    const res = await app.inject({
      method: "POST",
      url: "/account/discovery",
      headers: { origin },
      payload: { url: urls[1], sha: "2".repeat(40), graph: true },
    });
    const { map } = res.json();
    assert.equal(map.javaUnavailable, true);
    assert.equal(map.failed.length, 4);
    assert.ok(map.nodes.some((n) => n.name === "healthy"));
  } finally {
    if (old === undefined) delete process.env.REPORBIS_JAVA;
    else process.env.REPORBIS_JAVA = old;
  }
});
