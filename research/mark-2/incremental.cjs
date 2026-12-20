// TypeScript declaration and module graph replay. Does not execute the input project.
const ts = require("typescript");
const path = require("node:path");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const root = path.resolve(process.argv[2]);
const sha = execFileSync("git", ["-C", root, "rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();
assert.equal(sha, "e3309646b9165cffa3e0af305d9c01f6167bc2da");
const base = path.join(root, "packages/zod/src/v4");
const canonical = (p) => path.resolve(p).toLowerCase();
const key = (p) => path.relative(base, p).replaceAll("\\", "/");
const options = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  strict: true,
  types: [],
  skipLibCheck: true,
  esModuleInterop: true,
  declaration: true,
  emitDeclarationOnly: true,
};
const digest = (t) => createHash("sha256").update(t).digest("hex");
function scan(overlays) {
  const host = ts.createCompilerHost(options);
  const read = host.readFile;
  host.readFile = (p) => overlays.get(canonical(p)) ?? read(p);
  const program = ts.createProgram(
    [path.join(base, "index.ts")],
    options,
    host,
  );
  const sources = program
    .getSourceFiles()
    .filter((f) =>
      canonical(f.fileName).startsWith(canonical(base) + path.sep),
    );
  const facts = new Map();
  for (const file of sources) {
    const imports = ts
      .preProcessFile(file.text)
      .importedFiles.map((x) => x.fileName);
    const deps = new Set();
    for (const spec of imports) {
      const target = ts.resolveModuleName(
        spec,
        file.fileName,
        options,
        host,
      ).resolvedModule;
      if (target) deps.add(key(target.resolvedFileName));
    }
    facts.set(key(file.fileName), {
      body: digest(file.text),
      deps: [...deps].sort(),
    });
  }
  const diagnostics = ts.getPreEmitDiagnostics(program);
  program.emit(
    undefined,
    (name, text, bom, onError, sourceFiles) => {
      for (const f of sourceFiles || []) {
        const record = facts.get(key(f.fileName));
        if (record) record.surface = digest(text);
      }
    },
    undefined,
    true,
  );
  for (const f of facts.values()) assert.ok(f.surface);
  return { facts, diagnostics: diagnostics.length };
}
function closure(facts, seed) {
  const affected = new Set(seed);
  for (const changed of affected) {
    for (const [name, record] of facts)
      if (record.deps.includes(changed)) affected.add(name);
  }
  return affected;
}
const initial = scan(new Map());
const tests = [
  [
    "body",
    "core/util.ts",
    "return val;",
    "const identity = val; return identity;",
  ],
  [
    "signature",
    "core/util.ts",
    "export function assertIs<T>(_arg: T): void {}",
    "export function assertIs<T>(_arg: T, label?: string): void {}",
  ],
  ["inferred literal", "core/versions.ts", "minor: 6,", "minor: 7,"],
  ["widened value", "core/versions.ts", "7 as number", "8 as number"],
  ["removed export", "core/index.ts", 'export * from "./versions.js";', ""],
];
const results = [];
for (const [label, name, before, after] of tests) {
  const filename = path.join(base, name);
  const content = fs.readFileSync(filename, "utf8");
  assert.ok(content.includes(before));
  const fresh = scan(
    new Map([[canonical(filename), content.replace(before, after)]]),
  );
  const old = initial.facts.get(name);
  const updated = fresh.facts.get(name);
  assert.notEqual(old.body, updated.body);
  const changed = old.surface !== updated.surface;
  const selected = changed ? closure(initial.facts, [name]) : new Set([name]);
  const replay = new Map(initial.facts);
  for (const item of selected) replay.set(item, fresh.facts.get(item));
  const missed = [...fresh.facts.keys()].filter(
    (k) => JSON.stringify(replay.get(k)) !== JSON.stringify(fresh.facts.get(k)),
  );
  const removed = [...replay.keys()].filter((k) => !fresh.facts.has(k));
  results.push({
    label,
    changed,
    selected: selected.size,
    diagnostics: fresh.diagnostics,
    missed,
    removed,
    surfaceChanges: [...fresh.facts].filter(
      ([k, v]) => initial.facts.get(k)?.surface !== v.surface,
    ).length,
  });
}
console.log(
  JSON.stringify(
    {
      sha,
      typescript: ts.version,
      files: initial.facts.size,
      diagnostics: initial.diagnostics,
      tests: results,
    },
    null,
    2,
  ),
);
