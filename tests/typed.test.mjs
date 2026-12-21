import { test } from "node:test";
import assert from "node:assert/strict";
import { origin, publicFixture, urls } from "./public-fixture.mjs";
import { go, cs } from "./typed-fixture.mjs";
async function graph(provider) {
  const app = publicFixture([{}, provider], "Go");
  try {
    const res = await app.inject({
      method: "POST",
      url: "/account/discovery",
      headers: { origin },
      payload: { url: urls[1], sha: "2".repeat(40), graph: true },
    });
    assert.equal(res.statusCode, 200);
    return res.json().map;
  } finally {
    await app.close();
  }
}
test("Go and Roslyn resolve only same-scope unique declarations with the expected pinned lines", async () => {
  const g = await graph({
    ...go,
    ...cs,
    "other/store.go": "package orders\nfunc lookup(){}",
    "other.cs":
      "namespace Other; class OrderService { public void Lookup(string id){} }",
  });
  assert.deepEqual(g.failed, []);
  assert.deepEqual(g.invalid, []);
  assert.deepEqual(
    g.edges
      .filter((e) => e.kind === "call candidate")
      .map((e) => [
        g.nodes[e.from].name,
        e.line,
        g.nodes[e.to].name,
        g.nodes[e.to].line,
      ]),
    [
      ["show", 5, "lookup", 2],
      ["lookup", 2, "findByCode", 3],
      ["OrderController.Show", 7, "OrderService.Lookup", 3],
      ["OrderService.Lookup", 3, "OrderService.FindByCode", 4],
    ],
  );
  assert.equal(g.nodes.filter((n) => n.name === "GET /orders/:id").length, 2);
  assert.equal(g.edges.filter((e) => e.kind === "handler candidate").length, 2);
});
test("comments, strings, local shadows, dynamic routes, overloads and broken files produce no spurious links", async () => {
  const g = await graph({
    "bad.go": "package demo\nfunc broken(){",
    "bad.cs": "class Missing {",
    "main.go": `package demo
import "net/http"
func invoke(){ var x = "danger()" // danger()
  http.HandleFunc(path, danger)
  danger := other
  danger()
}
func danger(){}
func duplicate(){}
func start(){duplicate()}`,
    "extra.go": "package demo\nfunc duplicate(){}",
    "main.cs": `using Microsoft.AspNetCore.Mvc;
[Route(Config.Path)] class FakeController {
 [HttpGet("test")] public void Show(){ Target(1); }
 void Target(int x){}
 void Target(string x){}
 void Hidden(){ var x="secret-body"; /*Target(1);*/ }
}`,
  });
  assert.deepEqual(g.failed, []);
  assert.deepEqual(g.invalid.sort(), ["bad.cs", "bad.go"]);
  assert.ok(!JSON.stringify(g).includes("secret-body"));
  assert.deepEqual(
    g.edges.filter((e) => e.kind.includes("candidate")),
    [],
  );
  assert.ok(g.unresolvedCalls >= 3);
});
test("unavailable Roslyn leaves Go intact and reports failed C# paths", async () => {
  const before = process.env.REPORBIS_PWSH;
  try {
    process.env.REPORBIS_PWSH = "reporbis-no-such-executable";
    const g = await graph({ ...go, ...cs });
    assert.equal(g.csharpUnavailable, true);
    assert.equal(g.failed.length, 2);
    assert.equal(g.scopes.Go.resolved, 2);
  } finally {
    if (before === undefined) delete process.env.REPORBIS_PWSH;
    else process.env.REPORBIS_PWSH = before;
  }
});
