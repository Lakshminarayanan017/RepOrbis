import Fastify from "fastify";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { publicAnalysis } from "../../apps/api/public.ts";
import {
  manifestEvidence,
  compatibility,
} from "../../apps/api/package-evidence.ts";
import { combine } from "../../apps/web/src/workspace-graph.ts";
import { flowIndex } from "../../apps/web/src/flow-index.ts";
const origin = "http://127.0.0.1:4317";
const maps = new Map(),
  results = [],
  edges = [],
  reports = [];
const locked = JSON.parse(readFileSync("package-lock.json")).packages;
const labels = JSON.parse(
  readFileSync("validation/mark-5/public-flow-holdout.json"),
);
for (const name of [...Object.keys(labels.sources), "fastify"]) {
  const base = "node_modules/" + name;
  const pkg = JSON.parse(readFileSync(base + "/package.json"));
  assert.equal(pkg.version, locked[base].version);
  const files = new Map();
  function walk(prefix) {
    for (const d of readdirSync(base + "/" + prefix, { withFileTypes: true })) {
      if (d.name === "node_modules" || d.name === ".git") continue;
      const path = prefix + d.name;
      if (d.isDirectory()) walk(path + "/");
      else if (d.isFile()) files.set(path, readFileSync(base + "/" + path));
    }
  }
  walk("");
  const hash = (bytes) => createHash("sha1").update(bytes).digest("hex");
  const tree = [...files].map(([path, b]) => ({
    path,
    type: "blob",
    mode: "100644",
    size: b.length,
    sha: createHash("sha1")
      .update("blob " + b.length + "\0")
      .update(b)
      .digest("hex"),
  }));
  const root = hash(JSON.stringify(tree)),
    sha = hash("local fixture " + root);
  const app = Fastify(),
    slug = "fixture/" + name;
  publicAnalysis(app, origin, async (input) => {
    const url = String(input),
      api = "https://api.github.com/repos/" + slug;
    if (url === api)
      return Response.json({
        id: 1,
        private: false,
        visibility: "public",
        full_name: slug,
      });
    if (url === api + "/git/commits/" + sha)
      return Response.json({ sha, tree: { sha: root } });
    if (url === api + "/git/trees/" + root + "?recursive=1")
      return Response.json({ sha: root, tree, truncated: false });
    const raw = "https://raw.githubusercontent.com/" + slug + "/" + sha + "/";
    assert.ok(url.startsWith(raw));
    const bytes = files.get(decodeURIComponent(url.slice(raw.length)));
    assert.ok(bytes);
    return new Response(bytes);
  });
  const start = performance.now();
  try {
    const res = await app.inject({
      method: "POST",
      url: "/account/discovery",
      headers: { origin },
      payload: { url: "https://github.com/" + slug, sha, graph: true },
    });
    assert.equal(res.statusCode, 200, name + " " + res.statusCode);
    const { map } = res.json();
    reports.push({
      name,
      version: pkg.version,
      treeDigest: root,
      files: tree.length,
      eligible: map.eligible,
      unscanned: map.unscanned,
      oversized: map.oversized,
      failed: map.failed.length,
      invalid: map.invalid.length,
      omitted: map.omitted,
      nodes: map.nodes.length,
      unresolved: map.unresolvedCalls,
      ms: Math.round(performance.now() - start),
    });
    maps.set(name, map);
    results.push({
      name,
      evidence: manifestEvidence(pkg, Object.keys(pkg.dependencies ?? {})),
    });
  } finally {
    await app.close();
  }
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
const graph = combine({ results, edges }, maps),
  trace = flowIndex(graph);
const ids = (name, line) =>
  graph.nodes
    .filter(
      (n) =>
        n.repo.name === name &&
        n.file === labels.sources[name][1] &&
        n.line === line,
    )
    .map((n) => n.id);
const calls = labels.crossings.map(([a, caller, line, b, target]) =>
  graph.edges.some(
    (e) =>
      e.pkg === b &&
      e.line === line &&
      ids(a, caller).includes(e.from) &&
      ids(b, target).includes(e.to),
  ),
);
const paths = labels.paths.map(([a, b]) =>
  ids(...a).some((start) =>
    ids(...b).some((end) => trace(start).path(end).length === 1),
  ),
);
const report = { reports, calls, paths };
console.log(report);
if (process.argv[2])
  writeFileSync(process.argv[2], JSON.stringify(report, null, 2) + "\n", {
    flag: "wx",
  });
assert.ok([...calls, ...paths].every(Boolean));
