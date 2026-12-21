import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { javaGraph } from "../../apps/api/java.ts";

const files = JSON.parse(
  execFileSync(
    process.env.REPORBIS_PYTHON ||
      (process.platform === "win32" ? "python" : "python3"),
    [
      "-I",
      "-S",
      "-X",
      "utf8",
      "-c",
      `
from pathlib import Path
import json, zipfile
jar=Path.home()/".m2/repository/org/springframework/boot/spring-boot-autoconfigure/3.5.3/spring-boot-autoconfigure-3.5.3-sources.jar"
base="org/springframework/boot/autoconfigure/"
with zipfile.ZipFile(jar) as z:
 print(json.dumps([dict(path=p+".java", text=z.read(base+p+".java").decode()) for p in [
 "web/servlet/error/BasicErrorController", "web/servlet/error/AbstractErrorController",
 "web/ErrorProperties", "graphql/rsocket/GraphQlRSocketController"]]))
`,
    ],
    { encoding: "utf8" },
  ),
);
const graph = await javaGraph(
  files,
  files.map((f) => f.path),
);
const calls = graph.edges.filter((e) =>
  ["calls", "call candidate"].includes(e.kind),
);
const labels = [];
function check(src, sites, dst, declaration) {
  for (const line of sites) {
    const file = files[src].path,
      provider = files[dst].path;
    const match = calls.some(
      (e) =>
        graph.nodes[e.from].file === file &&
        e.line === line &&
        graph.nodes[e.to].file === provider &&
        graph.nodes[e.to].line === declaration,
    );
    labels.push({ file, line, provider, declaration, match });
  }
}
check(0, [89, 101], 0, 111);
check(0, [113], 2, 73);
check(0, [116], 0, 135);
check(0, [119], 0, 149);
check(0, [122], 0, 163);
check(0, [125], 0, 178);
check(0, [136, 150, 164, 179], 0, 190);
check(1, [61], 1, 64);
check(1, [84, 93, 102, 112], 1, 115);
check(0, [87, 97, 107], 1, 123);
check(0, [89, 101], 1, 73);
check(0, [91], 1, 147);
check(0, [138], 1, 83);
check(0, [152], 1, 92);
check(0, [166], 1, 101);
check(0, [181], 1, 111);
const routes = graph.nodes.filter((n) => n.kind === "route").map((n) => n.name);
const report = {
  inputs: files.map(({ path, text }) => ({
    path,
    sha256: createHash("sha256").update(text).digest("hex"),
  })),
  labels,
  routes,
  invalid: graph.invalid,
  reported: calls.length,
  unresolved: graph.unresolvedCalls,
  omitted: graph.omitted,
};
if (process.argv[2])
  writeFileSync(process.argv[2], JSON.stringify(report, null, 2) + "\n", {
    flag: "wx",
  });
console.log({
  matched: labels.filter((l) => l.match).length,
  total: labels.length,
  missing: labels.filter((l) => !l.match).map((l) => [l.line, l.declaration]),
  routes,
  reported: calls.length,
  unresolved: graph.unresolvedCalls,
});
assert.deepEqual(graph.invalid, []);
assert.equal(graph.omitted, 0);
assert.deepEqual(routes, []);
assert.ok(labels.every((l) => l.match));
