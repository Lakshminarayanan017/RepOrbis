import test from "node:test";
import assert from "node:assert/strict";
import { extract } from "../apps/worker/code-map.mjs";
import { pairCalls } from "../apps/web/src/function-links.ts";
import {
  compatibility,
  manifestEvidence,
} from "../apps/api/package-evidence.ts";

test("safe manifest evidence evaluates ranges and refuses URL, alias and conditional entries", () => {
  const e = manifestEvidence(
    {
      version: "1.2.3",
      dependencies: {
        orders: "^1.2.0",
        token: "https://secret@example.test",
        other: "workspace:*",
        alias: "npm:alt@1",
      },
      exports: { ".": "./api.js" },
    },
    ["orders", "token", "other", "alias"],
  );
  assert.equal(e.entry, "api.js");
  assert.deepEqual(Object.keys(e.ranges), ["orders"]);
  assert.equal(compatibility(e.version, e.ranges.orders), "compatible");
  assert.equal(compatibility("2.0.0", e.ranges.orders), "incompatible");
  assert.equal(compatibility("1.3.0-beta.4", e.ranges.orders), "incompatible");
  assert.equal(compatibility(e.version, e.ranges.token), "unknown");
  assert.equal(
    manifestEvidence({ exports: { ".": { import: "./src.ts" } } }, []).entry,
    "",
  );
  assert.equal(manifestEvidence({ main: "../x.js" }, []).entry, "");
});
const scan = (text, paths = ["index.ts"]) => ({
  ...extract([{ path: "index.ts", text }], paths),
  skipped: { limit: 0 },
});
const edge = { pkg: "orders", compatibility: "compatible", ambiguous: false };
test("root calls match exported functions by format and original spelling", () => {
  const consumer = scan(`import {pay as submit} from 'orders';
import * as orders from 'orders';
import start from 'orders';
function checkout(){submit();orders.pay();start()}
function shadow(submit){submit()}
import type {cancel} from 'orders'; cancel();
import {pay} from 'orders/internal';pay();`);
  const provider = scan(
    "export function pay(){};export default function open(){}",
  );
  const pairs = pairCalls(consumer, provider, edge, "index.ts");
  assert.deepEqual(
    pairs.map((p) => [p.caller.name, p.line, p.target.name]),
    [
      ["checkout", 4, "pay"],
      ["checkout", 4, "pay"],
      ["checkout", 4, "open"],
    ],
  );
  for (const override of [
    { compatibility: "incompatible" },
    { compatibility: "unknown" },
    { ambiguous: true },
  ]) {
    assert.deepEqual(
      pairCalls(consumer, provider, { ...edge, ...override }, "index.ts"),
      [],
    );
  }
  assert.deepEqual(pairCalls(consumer, provider, edge, "other.ts"), []);
  assert.deepEqual(
    pairCalls(consumer, { ...provider, truncated: true }, edge, "index.ts"),
    [],
  );
  assert.deepEqual(
    pairCalls(
      consumer,
      {
        ...provider,
        packageExports: [
          ...provider.packageExports,
          ...provider.packageExports,
        ],
      },
      edge,
      "index.ts",
    ),
    [],
  );
});
test("CommonJS const bindings stay separate from ESM and nested workspaces", () => {
  const consumer = scan(
    "const {pay:submit}=require('orders');submit();const x=require('orders');x.pay();",
  );
  const provider = scan("function pay(){};exports.pay=pay;");
  assert.equal(pairCalls(consumer, provider, edge, "index.ts").length, 2);
  assert.deepEqual(
    pairCalls(consumer, scan("export function pay(){}"), edge, "index.ts"),
    [],
  );
  assert.deepEqual(
    extract(
      [{ path: "sub/a.ts", text: "import {pay} from 'orders';pay()" }],
      ["sub/a.ts", "sub/package.json"],
    ).packageCalls,
    [],
  );
});

test("direct CommonJS factories bind only literal unshadowed package roots", () => {
  const m = scan(`require('orders')(); require('orders').pay();
    function local(require){require('orders')()}
    require('orders/internal')();require(name)();require('orders',1)();
    require?.('orders')();require('orders')?.();require('orders')?.pay();
    require('orders')()();`);
  assert.deepEqual(
    m.packageCalls.map((c) => [c.pkg, c.key, c.line]),
    [
      ["orders", "", 1],
      ["orders", "pay", 1],
      ["orders", "", 5],
    ],
  );
});
test("legacy var imports require an unmodified direct-call binding", () => {
  const prefix = "var submit=require('orders'); ";
  assert.equal(scan(prefix + "function f(){submit()}").packageCalls.length, 1);
  for (const code of [
    "submit=other;submit()",
    "submit.pay()",
    "function f(submit){submit()} submit()",
    "eval('');submit()",
    "var alias=submit;submit()",
    "({submit}=other);submit()",
  ]) {
    assert.deepEqual(scan(prefix + code).packageCalls, [], code);
  }
});
test("JS metadata and attached helpers do not hide exports or resolve competing values", () => {
  function exportsFor(text) {
    return extract([{ path: "index.js", text }]).packageExports;
  }
  for (const src of [
    "function use(){};use.helper=()=>{};module.exports=use",
    "/** @callback use */\nfunction use(){};module.exports=use",
  ]) {
    assert.equal(exportsFor(src).length, 1);
  }
  assert.deepEqual(
    exportsFor("function use(){} function use(){} module.exports=use"),
    [],
  );
  assert.deepEqual(
    exportsFor("function use(){} module.exports=use; module.exports=use"),
    [],
  );
});

test("literal Function constructors expose the binding without interpreting the body", () => {
  const scanJS = (text) => extract([{ path: "index.js", text }]);
  const valid = scanJS(
    "const make=new Function('key','return hiddenBody(key)');module.exports={make}",
  );
  assert.deepEqual(
    valid.packageExports.map((e) => e.key),
    ["make"],
  );
  assert.ok(!JSON.stringify(valid).includes("hiddenBody"));
  for (const prefix of [
    "function Function(){};const make=new Function('a')",
    "const make=new Function(body)",
    "let make=new Function('a')",
    "const make=new other.Function('a')",
  ]) {
    assert.deepEqual(
      scanJS(prefix + ";module.exports={make}").packageExports,
      [],
    );
  }
});
