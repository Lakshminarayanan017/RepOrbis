import test from "node:test";
import assert from "node:assert/strict";
import { extract } from "../apps/worker/code-map.mjs";
test("linked exports preserve both default and named CommonJS candidates", () => {
  const m = scan({
    "app.js": "const api=require('./api');api();api.list()",
    "api.js":
      "exports=module.exports=make; function make(){} exports.list=()=>1;",
  });
  assert.deepEqual(
    calls(m, "call candidate").map((e) => e[1]),
    ["make", "list"],
  );
});
function scan(sources) {
  const m = extract(
    Object.entries(sources).map(([path, text]) => ({ path, text })),
  );
  assert.equal(
    Object.values(m.reasons).reduce((s, g) => s + g.count, 0),
    m.unresolvedCalls,
  );
  assert.ok(m.edges.every((e) => m.nodes[e.from] && m.nodes[e.to]));
  return m;
}
const calls = (m, kind = "calls") =>
  m.edges
    .filter((e) => e.kind === kind)
    .map((e) => [m.nodes[e.from].name, m.nodes[e.to].name, e.line]);
test("callback ownership, object methods, const aliases and chained results", () => {
  const m = scan({
    "src/test.ts": [
      "function pay(){}",
      "const alias=pay;",
      "function run(){",
      "  [1].forEach(() => alias());",
      "  const service = { process: () => pay() };",
      "  service.process();",
      "  function create(){return service}",
      "  create().process();",
      "  (()=>pay())();",
      "}",
    ].join("\n"),
  });
  const edges = calls(m);
  const callback = m.nodes.find((n) => n.kind === "callback");
  assert.ok(callback);
  assert.ok(
    edges.some(([a, b, l]) => a === callback.name && b === "pay" && l === 4),
  );
  assert.ok(!edges.some(([a, b]) => a === "run" && b === "pay"));
  assert.deepEqual(
    edges.filter((e) => e[1] === "process").map((e) => e[2]),
    [6, 8],
  );
  assert.ok(
    edges.some(([a, b, l]) => a === "process" && b === "pay" && l === 5),
  );
  assert.equal(m.unresolvedCalls, 1);
});
test("CommonJS default, named, destructured and forwarded imports stay candidates", () => {
  const m = scan({
    "lib.js": "const send=()=>42; module.exports={send};",
    "via.js": "module.exports=require('./lib');",
    "fn.js": "module.exports=function charge(){};",
    "app.js":
      "const lib=require('./via');\nlib.send();\nconst {send: renamed}=require('./lib');\nrenamed();\nrequire('./fn')();",
  });
  assert.deepEqual(calls(m, "call candidate"), [
    ["app.js", "send", 2],
    ["app.js", "send", 4],
    ["app.js", "charge", 5],
  ]);
  assert.equal(m.reasons["CommonJS candidate"].count, 3);
  assert.equal(calls(m).length, 0);
});
test("shadowed require, conflicting providers, dynamic require and cycles do not invent targets", () => {
  const m = scan({
    "foo.js": "exports.x=()=>1;exports.x=()=>2;",
    "cycle.js": "module.exports=require('./cycle');",
    "app.js":
      "function test(require){require('./foo')}\nrequire('./foo').x();\nrequire('./cycle')();\nrequire(path);\nrequire('outside')();",
  });
  assert.deepEqual(calls(m, "call candidate"), []);
  assert.equal(calls(m).length, 0);
  assert.equal(
    m.edges.filter(
      (e) =>
        e.kind === "require candidate" &&
        e.line === 1 &&
        m.nodes[e.from].file === "app.js",
    ).length,
    0,
  );
  assert.equal(m.reasons["Dynamic require"].count, 1);
  assert.equal(m.reasons["Package or built-in"].count, 1);
});
test("unresolved samples stay bounded and omit source code", () => {
  const m = scan({
    "x.ts":
      "function call(fn:()=>void){\n" + 'fn("not-saved");\n'.repeat(12) + "}",
  });
  assert.equal(m.unresolvedCalls, 12);
  assert.equal(m.reasons["Parameter or injected function"].examples.length, 3);
  assert.ok(!JSON.stringify(m).includes("not-saved"));
});
