import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { publicFixture, urls, origin } from "../../tests/public-fixture.mjs";
const [, , directory, out] = process.argv;
const files = Object.fromEntries(
  ["path.go", "match.go", "Version.cs"].map((name) => [
    name,
    readFileSync(join(directory, name), "utf8").replace(/\r\n/g, "\n"),
  ]),
);
const labels = [];
function check(file, sites, decl) {
  for (const line of sites) labels.push({ file, line, decl });
}
check("path.go", [172, 225], 72);
check("path.go", [224], 145);
check("match.go", [42, 80], 92);
check("match.go", [48, 63, 81], 121);
check("match.go", [153, 158], 197);
check("Version.cs", [165, 167, 173, 180, 242, 246], 181);
check("Version.cs", [256, 259, 263, 281, 290, 295, 309, 315], 318);
check("Version.cs", [349, 356, 364, 365, 372, 380], 385);
check("Version.cs", [153], 154);
check("Version.cs", [162], 152);
const app = publicFixture([{}, files], "Go");
try {
  const res = await app.inject({
    method: "POST",
    url: "/account/discovery",
    headers: { origin },
    payload: { url: urls[1], sha: "2".repeat(40), graph: true },
  });
  assert.equal(res.statusCode, 200);
  const g = res.json().map;
  const predictions = g.edges
    .filter((e) => e.kind === "call candidate")
    .map((e) => ({
      file: g.nodes[e.from].file,
      line: e.line,
      decl: g.nodes[e.to].line,
      target: g.nodes[e.to].file,
    }));
  const matches = (l, p) =>
    l.file === p.file &&
    l.file === p.target &&
    p.line === l.line &&
    p.decl === l.decl;
  const missing = labels.filter((l) => !predictions.some((p) => matches(l, p)));
  const other = predictions.filter((p) => !labels.some((l) => matches(l, p)));
  const result = {
    inputs: Object.entries(files).map(([file, s]) => ({
      file,
      sha256: createHash("sha256").update(s).digest("hex"),
    })),
    labels,
    predictions,
    missing,
    other,
    invalid: g.invalid,
    failed: g.failed,
    omitted: g.omitted,
    scopes: g.scopes,
  };
  console.log({
    missing,
    other,
    invalid: g.invalid,
    failed: g.failed,
    omitted: g.omitted,
    scopes: g.scopes,
  });
  if (out)
    writeFileSync(out, JSON.stringify(result, null, 2) + "\n", { flag: "wx" });
  assert.deepEqual(g.failed, []);
  assert.deepEqual(g.invalid, []);
  assert.equal(missing.length, 0);
} finally {
  await app.close();
}
