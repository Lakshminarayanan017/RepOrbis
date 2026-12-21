import { pythonGraph } from "../../apps/api/python.ts";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const root = execFileSync(
  process.env.REPORBIS_PYTHON ||
    (process.platform === "win32" ? "python" : "python3"),
  [
    "-I",
    "-S",
    "-X",
    "utf8",
    "-c",
    "import sysconfig,json,sys;print(json.dumps([sysconfig.get_path('stdlib'),sysconfig.get_path('purelib'),sys.version.split()[0]]))",
  ],
  { encoding: "utf8" },
);
const [stdlib, site, version] = JSON.parse(root);
const locations = [
  "urllib/parse.py",
  "genericpath.py",
  "posixpath.py",
  "ntpath.py",
  "requests/api.py",
  "requests/utils.py",
  "requests/sessions.py",
  "fastapi/routing.py",
  "flask/helpers.py",
];
const files = locations.map((path, i) => ({
  path,
  text: readFileSync(join(i < 4 ? stdlib : site, path), "utf8"),
}));
const examples = [];
function check(file, lines, target, dest = file) {
  for (const line of lines)
    examples.push({
      file: locations[file],
      line,
      target: locations[dest],
      declaration: target,
    });
}
check(0, [392, 458, 532, 600, 743, 744], 114);
check(0, [393], 437);
check(0, [396], 402);
check(0, [787], 644);
check(0, [881], 818);
check(2, [125], 121, 1);
check(2, [90, 497, 540], 144, 1);
check(3, [206, 208], 121, 1);
check(3, [117, 735, 797], 144, 1);
check(4, [73, 85, 100, 115, 130, 145, 157], 14);
check(5, [822, 871], 755);
check(5, [872], 816);
check(6, [103, 490, 493, 494, 774, 775, 776, 777], 61);
check(6, [298, 481], 207, 5);
check(6, [316, 684], 854, 5);
check(6, [760], 816, 5);
check(7, [810], 748);
check(7, [1217], 367);
check(7, [3266], 225);
check(8, [519, 573], 394);
const graph = await pythonGraph(files, locations);
const edges = graph.edges.filter((e) =>
  ["calls", "call candidate"].includes(e.kind),
);
for (const x of examples) {
  x.matched = edges.some(
    (e) =>
      graph.nodes[e.from].file === x.file &&
      e.line === x.line &&
      graph.nodes[e.to].file === x.target &&
      graph.nodes[e.to].line === x.declaration,
  );
}
const report = {
  version,
  inputs: files.map(({ path, text }) => ({
    path,
    sha256: createHash("sha256").update(text).digest("hex"),
  })),
  invalid: graph.invalid,
  omitted: graph.omitted,
  unresolved: graph.unresolvedCalls,
  reported: edges.length,
  examples,
};
console.log({
  total: examples.length,
  missing: examples.filter((x) => !x.matched),
  invalid: graph.invalid,
  omitted: graph.omitted,
  unresolved: graph.unresolvedCalls,
  reported: edges.length,
});
if (process.argv[2])
  writeFileSync(process.argv[2], JSON.stringify(report, null, 2) + "\n", {
    flag: "wx",
  });
assert.ok(examples.every((x) => x.matched));
