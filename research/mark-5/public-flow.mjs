import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import {
  manifestEvidence,
  compatibility,
} from "../../apps/api/package-evidence.ts";
import { extract } from "../../apps/worker/code-map.mjs";
import { combine } from "../../apps/web/src/workspace-graph.ts";
import { flowIndex } from "../../apps/web/src/flow-index.ts";
const read = (path) => readFileSync(path, "utf8");
const { sources, crossings, paths } = JSON.parse(
  read(process.argv[3] ?? "validation/mark-5/public-flow-labels.json"),
);
const lock = JSON.parse(read("package-lock.json")).packages;
const results = [],
  edges = [],
  maps = new Map(),
  inputs = {};
for (const [name, [version, ...files]] of Object.entries(sources)) {
  const base = "node_modules/" + name;
  const pkg = JSON.parse(read(base + "/package.json"));
  assert.equal(pkg.name, name);
  assert.equal(pkg.version, version);
  assert.equal(lock[base].version, version);
  const evidence = manifestEvidence(pkg, Object.keys(pkg.dependencies ?? {}));
  results.push({ name, evidence });
  const data = files.map((path) => ({ path, text: read(base + "/" + path) }));
  inputs[name] = {
    version,
    repository: pkg.repository.url,
    files: Object.fromEntries(
      data.map((f) => [
        f.path,
        createHash("sha256").update(f.text).digest("hex"),
      ]),
    ),
  };
  const map = extract(data);
  assert.equal(map.invalid.length, 0);
  assert.ok(!map.omitted);
  maps.set(name, { ...map, failed: [], skipped: { limit: 0 }, unscanned: 1 });
}
for (const from of results)
  for (const to of results) {
    const range = from.evidence.ranges[to.name];
    if (range)
      edges.push({
        from: from.name,
        to: to.name,
        pkg: to.name,
        ambiguous: false,
        compatibility: compatibility(to.evidence.version, range),
      });
  }
const g = combine({ results, edges }, maps),
  trace = flowIndex(g);
const ref = (name, line, file = sources[name][1]) =>
  name + "/" + file + ":" + line;
const at = (n) => n.repo.name + "/" + n.file + ":" + n.line;
const expected = crossings.map(
  ([a, caller, line, b, target, file]) =>
    ref(a, caller, file) + " @" + line + " -> " + ref(b, target),
);
const observed = g.edges
  .filter((e) => e.pkg)
  .map((e) => at(g.nodes[e.from]) + " @" + e.line + " -> " + at(g.nodes[e.to]));
const extra = [...observed];
const missing = expected.filter((key) => {
  const i = extra.indexOf(key);
  if (i < 0) return true;
  extra.splice(i, 1);
  return false;
});
const checks = paths.map((path) => {
  const want = path.map((pair) => ref(...pair));
  const ids = want.map((key) => g.nodes.filter((n) => at(n) === key));
  const origin = ids[0],
    end = ids.at(-1);
  const steps =
    origin.length === 1 && end.length === 1
      ? trace(origin[0].id).path(end[0].id)
      : [];
  const got = steps.length
    ? [at(origin[0]), ...steps.map((e) => at(g.nodes[e.to]))]
    : [];
  return { want, got, match: JSON.stringify(want) === JSON.stringify(got) };
});
const correct = expected.length - missing.length;
const score = {
  expected: expected.length,
  reported: observed.length,
  correct,
  precision: observed.length ? correct / observed.length : null,
  recall: correct / expected.length,
  paths: checks.length,
  matchedPaths: checks.filter((c) => c.match).length,
};
const report = { inputs, score, missing, extra, observed, checks };
console.log({ score, missing, extra });
if (process.argv[2])
  writeFileSync(process.argv[2], JSON.stringify(report, null, 2) + "\n", {
    flag: "wx",
  });
