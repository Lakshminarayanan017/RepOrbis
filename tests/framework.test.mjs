import test from "node:test";
import assert from "node:assert/strict";
import { extract } from "../apps/worker/code-map.mjs";
const scan = (files) =>
  extract(Object.entries(files).map(([path, text]) => ({ path, text })));
test("Express registrations bind literal handlers and stay distinct from runtime calls", () => {
  const m = scan({
    "src/app.ts":
      'import express from "express";const api=express.Router();function save(){} api.post("/orders",save,()=>save()); api.get(dynamic,save); api.get("/missing"); api.get("setting");',
    "example.ts": "const app={get(a,b){}};app.get('/wrong',()=>{});",
    "shadow.js":
      "function factory(require){ const app=require('express')();app.get('/wrong',()=>{})}",
  });
  assert.deepEqual(
    m.nodes.filter((n) => n.kind === "route").map((n) => n.name),
    ["POST /orders"],
  );
  assert.equal(m.edges.filter((e) => e.kind === "handler candidate").length, 2);
  assert.equal(
    m.edges.filter((e) => e.kind === "calls" && m.nodes[e.to].name === "save")
      .length,
    1,
  );
});
test("root-relative CommonJS factory and file scopes", () => {
  const m = scan({
    "lib/express.js":
      "exports=module.exports=createApplication;function createApplication(){}",
    "index.js": "module.exports=require('./lib/express')",
    "test/api.js":
      "var express=require('..'); var app=express(); it('test',()=>app.get('/',()=>{}))",
    "examples/demo.js": "require('express')().get('/example',()=>{});",
  });
  assert.equal(m.nodes.filter((n) => n.kind === "route").length, 2);
  assert.equal(m.reasons["Unbound test hook"].count, 1);
  assert.ok(m.scopes.Tests.unresolved > 0 && m.scopes.Examples.unresolved > 0);
  assert.equal(
    Object.values(m.scopes).reduce((a, b) => a + b.unresolved, 0),
    m.unresolvedCalls,
  );
  assert.equal(m.edges.filter((e) => e.kind === "call candidate").length, 1);
});
test("package sites include scoped subpaths but exclude builtins, relative imports and local require", () => {
  const m = scan({
    "src/app.ts":
      'import type {X} from "@org/shop/types";\nexport {f} from "payments/api";\nrequire("receipts");require("fs");require("node:path");require("./local");function local(require){require("other")}',
  });
  assert.deepEqual(
    m.packages.map((p) => [p.kind, p.pkg, p.line]),
    [
      ["type-only", "@org/shop", 1],
      ["re-export", "payments", 2],
      ["require", "receipts", 3],
    ],
  );
});
test("bound aliases and literal object properties resolve without guessing computed names", () => {
  const m = scan({
    "src/app.ts":
      "function run(){};const obj={execute:run};const invoke=obj.execute;invoke();obj['execute']();obj[key]()",
  });
  assert.equal(
    m.edges.filter((e) => e.kind === "calls" && m.nodes[e.to].name === "run")
      .length,
    2,
  );
  assert.equal(m.reasons["Computed property"].count, 1);
});
