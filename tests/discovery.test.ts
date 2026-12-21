import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import Fastify from "fastify";
import { publicAnalysis } from "../apps/api/public.ts";
import { inventory } from "../apps/api/discovery.ts";

const sha = "a".repeat(40),
  root = "b".repeat(40);
const source =
  'import {pay} from "./pay";\nexport function order(){return pay()}\nrequire("./pay.js")';
const bytes = Buffer.from(source);
const blob = createHash("sha1")
  .update("blob " + bytes.length + "\0")
  .update(bytes)
  .digest("hex");
const entry = (path: string, mode = "100644") => ({
  path,
  sha: blob,
  type: "blob",
  mode,
  size: bytes.length,
});
const tree = {
  sha: root,
  truncated: true,
  tree: [
    entry("src/order.ts"),
    entry("src/pay.ts"),
    entry("packages/x/package.json"),
    entry(".env.local"),
    entry("vendor/a.js"),
    entry("x.ts", "120000"),
    entry("../bad.ts"),
    { ...entry("large.ts"), size: 65537 },
  ],
};
test("inventory retains nested packages and flags partial coverage", () => {
  const result = inventory(tree);
  assert.equal(result.truncated, true);
  assert.deepEqual(result.skipped, { unsafe: 2, excluded: 2, limit: 0 });
  assert.equal(result.files[2].marker, "npm package");
  assert.equal(result.files[3].readable, false);
  assert.equal(
    inventory({
      ...tree,
      tree: Array.from({ length: 5002 }, (_, i) => entry(i + ".js")),
    }).skipped.limit,
    2,
  );
});
test("public pinned ingestion validates tree membership and blob identity before parsing", async (t) => {
  const app = Fastify();
  t.after(() => app.close());
  const origin = "http://127.0.0.1:4317";
  const requests: string[] = [];
  let hidden = false,
    corrupt = false,
    quota = false,
    mismatch = false;
  publicAnalysis(app, origin, async (input, init) => {
    assert.equal(init?.redirect, "error");
    assert.equal(new Headers(init?.headers).has("authorization"), false);
    const url = String(input);
    requests.push(url);
    const base = "https://api.github.com/repos/acme/shop";
    if (quota) return new Response(null, { status: 429 });
    if (url === base)
      return Response.json({
        private: hidden,
        visibility: hidden ? "private" : "public",
        full_name: "acme/shop",
      });
    if (url === base + "/git/commits/" + sha)
      return Response.json({ sha, tree: { sha: root } });
    if (url === base + "/git/trees/" + root + "?recursive=1")
      return Response.json({ ...tree, sha: mismatch ? sha : root });
    if (url === base + "/git/blobs/" + blob)
      return Response.json({
        sha: blob,
        size: bytes.length,
        encoding: "base64",
        content: (corrupt ? Buffer.alloc(bytes.length, 65) : bytes).toString(
          "base64",
        ),
      });
    throw Error(url);
  });
  const scan = (path?: string, revision = sha, host = origin) =>
    app.inject({
      method: "POST",
      url: "/account/discovery",
      headers: { origin: host },
      payload: { url: "https://github.com/acme/shop", sha: revision, path },
    });
  assert.equal((await scan(undefined, "main")).statusCode, 400);
  assert.equal(
    (await scan(undefined, sha, "https://other.test")).statusCode,
    403,
  );
  assert.equal(requests.length, 0);
  hidden = true;
  assert.equal((await scan()).statusCode, 503);
  assert.equal(requests.length, 1);
  hidden = false;
  quota = true;
  assert.equal((await scan()).statusCode, 429);
  quota = false;
  mismatch = true;
  assert.equal((await scan()).statusCode, 503);
  mismatch = false;
  assert.equal((await scan()).json().files.length, 4);
  for (const path of ["x.ts", "../bad.ts", "large.ts", "unknown.js"])
    assert.equal((await scan(path)).statusCode, 422);
  assert.ok(!requests.some((r) => r.includes("/blobs/")));
  corrupt = true;
  assert.equal((await scan("src/order.ts")).statusCode, 422);
  corrupt = false;
  const response = await scan("src/order.ts");
  assert.equal(response.statusCode, 200);
  assert.equal(response.json().imports[1].specifier, "./pay.js");
  assert.deepEqual(response.json().symbols, [
    { name: "order", line: 2, kind: "Function" },
  ]);
  assert.deepEqual(response.json().imports[0].candidates, ["src/pay.ts"]);
  assert.ok(!response.body.includes("return pay"));
});
