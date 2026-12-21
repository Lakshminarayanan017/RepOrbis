import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { publicAnalysis } from "../apps/api/public.ts";
import type { CodeMap } from "../apps/api/discovery.ts";

test("public graph reuse, clean parity, isolation and fail-closed revalidation", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "reporbis-m57-"));
  const db = join(dir, "graphs.sqlite");
  const name = "sample/demo",
    origin = "http://127.0.0.1:4317";
  let repo = 77,
    raw = 0,
    trees = 0,
    checks = 0,
    deny = Infinity,
    throttle = false;
  let revision = 1;
  const sources = new Map([
    [
      "src/use.ts",
      "import {Payment} from './payment';\nexport function buy(){ const p=new Payment(); p.charge(); }",
    ],
    [
      "src/payment.ts",
      "export class Payment {charge(){return 'not-stored-literal'}}",
    ],
    [
      "src/ambiguous.ts",
      "class A{save(){}} class B{save(){}} function uncertain(x:A|B,y:any){x.save();y.save()}",
    ],
  ]);
  const open = () => {
    const app = Fastify();
    publicAnalysis(
      app,
      origin,
      async (input) => {
        const url = new URL(String(input));
        if (url.hostname === "raw.githubusercontent.com") {
          raw++;
          return new Response(
            sources.get(url.pathname.split("/").slice(4).join("/")),
          );
        }
        if (url.pathname.endsWith(name)) {
          checks++;
          if (throttle) return new Response(null, { status: 429 });
          return Response.json({
            id: repo,
            full_name: name,
            visibility: "public",
            private: checks >= deny,
          });
        }
        const treeSha = String(revision + 4).repeat(40);
        if (url.pathname.includes("/commits/"))
          return Response.json({
            sha: String(revision).repeat(40),
            tree: { sha: treeSha },
          });
        trees++;
        return Response.json({
          sha: treeSha,
          truncated: false,
          tree: Array.from(sources, ([path, text]) => ({
            type: "blob",
            path,
            size: text.length,
            mode: "100644",
            sha: createHash("sha1")
              .update("blob " + text.length + "\0" + text)
              .digest("hex"),
          })),
        });
      },
      db,
    );
    return app;
  };
  let app = open();
  t.after(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const scan = (clean = false) =>
    app.inject({
      url: "/account/discovery",
      method: "POST",
      headers: { origin },
      payload: {
        url: "https://github.com/" + name,
        graph: true,
        sha: String(revision).repeat(40),
        clean,
      },
    });
  const first = (await scan()).json();
  assert.deepEqual(first.scan, { hit: false, reused: 0, persistent: true });
  assert.equal(raw, 3);
  const map: CodeMap = first.map;
  assert.deepEqual(
    map.edges
      .filter((e) => e.kind === "calls")
      .map((e) => [map.nodes[e.from].name, map.nodes[e.to].name]),
    [["buy", "charge"]],
  );
  assert.equal(map.unresolvedCalls, 2);
  await app.close();
  assert.equal(readFileSync(db).includes("not-stored-literal"), false);
  app = open();
  const reopened = (await scan()).json();
  assert.equal(reopened.scan.hit, true);
  assert.deepEqual(reopened.map, map);
  assert.equal(raw, 3);
  assert.equal(trees, 1);
  throttle = true;
  assert.equal((await scan()).statusCode, 429);
  throttle = false;
  deny = checks + 2;
  const denied = await scan();
  assert.equal(denied.statusCode, 503);
  assert.equal(denied.body, "");
  deny = Infinity;
  repo++;
  assert.equal((await scan()).json().scan.hit, false);
  assert.equal(raw, 6);
  revision++;
  sources.set("src/payment.ts", "export class Payment {refund(){}}");
  const changed = (await scan()).json();
  assert.equal(changed.scan.reused, 2);
  assert.equal(raw, 7);
  assert.equal(
    changed.map.edges.some((e: { kind: string }) => e.kind === "calls"),
    false,
  );
  const rebuilt = (await scan(true)).json();
  assert.equal(raw, 10);
  assert.deepEqual(changed.map, rebuilt.map);
});
