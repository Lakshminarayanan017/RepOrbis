import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { createHash } from "node:crypto";
import { publicAnalysis } from "../apps/api/public.ts";
import { positions } from "../apps/web/src/code-layout.ts";
import type { CodeMap } from "../apps/api/discovery.ts";
test("pinned source graph verifies bytes, binds aliases and suppresses a revoked result", async (t) => {
  const app = Fastify();
  t.after(() => app.close());
  const origin = "http://127.0.0.1:4317",
    name = "example/cart",
    sha = "3".repeat(40),
    root = "4".repeat(40);
  const files = new Map([
    [
      "prisma/schema.prisma",
      'datasource db {\n url = "omit-connection-string"\n}\nmodel Order {\n id Int @id\n}',
    ],
    [
      "services/cart/openapi.yaml",
      "openapi: 3.1.0\ninfo: {title: Cart}\npaths:\n  /cart:\n    get: {operationId: getCart, description: omit-this-example}",
    ],
    [
      "package-lock.json",
      JSON.stringify({
        lockfileVersion: 3,
        packages: {
          "": { dependencies: { tax: "^2.0.0" } },
          "node_modules/tax": {
            version: "2.1.0",
            resolved: "https://example.invalid/private-metadata",
          },
        },
      }),
    ],
    ["src/tax.ts", "import {rate} from 'tax';rate()"],
    [
      "src/order.ts",
      "import {pay as charge} from './payments';\nexport function order(){charge()}\nfunction other(charge:()=>void){charge()}",
    ],
    ["src/payments.ts", "export const pay=()=>true;"],
    ["src/index.js", "require('./payments')"],
    ["src/invalid.ts", "export function ?"],
    ["src/corrupt.ts", "function wrong(){}"],
    ["src/a b.ts", "class Test{ method(){} }"],
  ]);
  const tree = Array.from(files, ([path, text]) => ({
    path,
    type: "blob",
    mode: "100644",
    size: text.length,
    sha: createHash("sha1")
      .update("blob " + text.length + "\0" + text)
      .digest("hex"),
  }));
  let checks = 0,
    deny = Infinity;
  publicAnalysis(app, origin, async (input, init) => {
    const url = String(input),
      base = "https://api.github.com/repos/" + name;
    assert.equal(init?.redirect, "error");
    assert.equal(new Headers(init?.headers).has("authorization"), false);
    if (url === base)
      return Response.json({
        id: 1,
        private: ++checks >= deny,
        visibility: "public",
        full_name: name,
      });
    if (url === base + "/git/commits/" + sha)
      return Response.json({ sha, tree: { sha: root } });
    if (url === base + "/git/trees/" + root + "?recursive=1")
      return Response.json({ sha: root, tree, truncated: false });
    const prefix =
      "https://raw.githubusercontent.com/" + name + "/" + sha + "/";
    assert.ok(url.startsWith(prefix));
    const key = decodeURIComponent(url.slice(prefix.length));
    return new Response(key.includes("corrupt") ? "x" : files.get(key));
  });
  const scan = () =>
    app.inject({
      method: "POST",
      url: "/account/discovery",
      headers: { origin },
      payload: { url: "https://github.com/" + name, sha, graph: true },
    });
  const r = await scan();
  assert.equal(r.statusCode, 200);
  const map: CodeMap = r.json().map;
  assert.equal(map.schema?.models[0].fields[0].line, 5);
  assert.ok(!r.body.includes("omit-connection-string"));
  assert.equal(map.contracts.specs[0].operations[0].line, 5);
  assert.ok(!r.body.includes("omit-this-example"));
  assert.deepEqual(map.failed, ["src/corrupt.ts"]);
  assert.deepEqual(map.invalid, ["src/invalid.ts"]);
  assert.equal(map.unresolvedCalls, 2);
  assert.deepEqual(map.pins, { tax: "2.1.0" });
  assert.ok(!r.body.includes("private-metadata"));
  assert.deepEqual(
    map.edges
      .filter((e) => e.kind === "calls")
      .map((e) => [map.nodes[e.from].name, map.nodes[e.to].name, e.line]),
    [["order", "pay", 2]],
  );
  assert.ok(map.edges.some((e) => e.kind === "require candidate"));
  assert.ok(map.edges.some((e) => e.kind === "imports"));
  assert.equal(positions(map).order.length, 5);
  assert.ok(positions(map).points.every((p) => Number.isFinite(p.x + p.y)));
  assert.ok(!r.body.includes("return true"));
  deny = checks + 2;
  const blocked = await scan();
  assert.equal(blocked.statusCode, 503);
  assert.equal(blocked.body, "");
});
