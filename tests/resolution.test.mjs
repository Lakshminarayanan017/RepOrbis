import test from "node:test";
import assert from "node:assert/strict";
import { extract } from "../apps/worker/code-map.mjs";

test("an unrelated script cannot supply a missing local function", () => {
  const m = extract([
    { path: "a.js", text: "function local(){} local()" },
    { path: "b.js", text: "local()" },
  ]);
  assert.deepEqual(
    m.edges.filter((e) => e.kind === "calls").map((e) => m.nodes[e.from].file),
    ["a.js"],
  );
  assert.equal(m.unresolvedCalls, 1);
});

test("labeled static call targets and required abstentions", () => {
  const cases = [
    ["const {save}=api; save()", "save"],
    ["const {save:write}=api; write()", "save"],
    ["const {send}=api; send()", "send"],
    ["const {flush}=api; flush()", "flush"],
    ["const method=api['save']; method()", "save"],
    ["const {'save':fn}=api; fn()", "save"],
    ["const {save}=other; save()", "alternate"],
    ["new Client().submit()", "submit"],
    ["const {save=alternate}=api; save()", null],
    ["let {save}=api; save()", null],
    ["const {save}=coin?api:other; save()", null],
    ["const {save}=unknownObject; save()", null],
    ["const { [dynamic]:fn }=api; fn()", null],
    ["const fn=api[dynamic]; fn()", null],
    ["const {...rest}=api; rest()", null],
    ["api.save?.()", null],
  ];
  const files = cases.map(([site], i) => ({
    path: "case" + i + ".ts",
    text: `function save() {}
function alternate() {}
const api = {save, send(){}, flush:()=>{}};
const other = {save:alternate};
class Client { submit = () => {}; }
{ ${site} }`,
  }));
  const m = extract(files);
  assert.deepEqual(m.invalid, []);
  const calls = m.edges.filter((e) => e.kind === "calls");
  for (const [i, [site, expected]] of cases.entries()) {
    const targets = calls
      .filter((e) => m.nodes[e.from].file === files[i].path)
      .map((e) => [m.nodes[e.to].file, m.nodes[e.to].name]);
    assert.deepEqual(
      targets,
      expected ? [[files[i].path, expected]] : [],
      site,
    );
  }
  assert.equal(m.unresolvedCalls, 8);
});
