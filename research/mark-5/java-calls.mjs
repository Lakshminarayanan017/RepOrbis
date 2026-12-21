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
import os,zipfile,json
with zipfile.ZipFile(os.path.join(os.environ["JAVA_HOME"],"lib","src.zip")) as z:
 print(json.dumps([dict(path=p+".java",text=z.read("java.base/java/"+p+".java").decode()) for p in ["util/Optional","util/Objects","util/ArrayList","lang/Math"]]))
`,
    ],
    { encoding: "utf8" },
  ),
);
const labels = [];
function check(file, sites, declaration, provider = file) {
  for (const line of sites)
    labels.push({
      file: files[file].path,
      line,
      provider: files[provider].path,
      declaration,
    });
}
check(0, [215, 257, 285, 309, 334], 153);
check(0, [218, 258, 286], 86);
check(0, [260], 126);
check(0, [427], 63, 1);
check(2, [220, 244, 678, 710], 231);
check(2, [454, 486], 243);
check(2, [286], 289);
check(2, [315], 318);
check(2, [481, 700], 754);
check(2, [508, 629], 637);
check(2, [532, 583], 571);
check(2, [543, 561], 63, 1);
const graph = await javaGraph(
  files,
  files.map((f) => f.path),
);
const calls = graph.edges.filter(
  (e) => e.kind === "calls" || e.kind === "call candidate",
);
for (const label of labels)
  label.match = calls.some(
    (e) =>
      graph.nodes[e.from].file === label.file &&
      e.line === label.line &&
      graph.nodes[e.to].file === label.provider &&
      graph.nodes[e.to].line === label.declaration,
  );
const ambiguous = [980, 1259, 1374].filter((line) =>
  calls.some(
    (e) => graph.nodes[e.from].file === "lang/Math.java" && e.line === line,
  ),
);
const report = {
  inputs: files.map(({ path, text }) => ({
    path,
    sha256: createHash("sha256").update(text).digest("hex"),
  })),
  labels,
  ambiguous,
  invalid: graph.invalid,
  reported: calls.length,
  unresolved: graph.unresolvedCalls,
  omitted: graph.omitted,
};
console.log({
  total: labels.length,
  missing: labels.filter((l) => !l.match),
  ambiguous,
  invalid: graph.invalid,
  reported: calls.length,
  unresolved: graph.unresolvedCalls,
  omitted: graph.omitted,
});
if (process.argv[2])
  writeFileSync(process.argv[2], JSON.stringify(report, null, 2) + "\n", {
    flag: "wx",
  });
assert.deepEqual(ambiguous, []);
assert.ok(labels.every((l) => l.match));
