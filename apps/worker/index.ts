import ts from "typescript";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";

export const hash = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");
export type Evidence = {
  id: string;
  repository: string;
  commit: string;
  path: string;
  firstLine: number;
  lastLine: number;
  excerpt: string;
};
export type Entity = {
  id: string;
  label: string;
  repository: string;
  evidence: string;
  entry: boolean;
  field: boolean;
  line: number;
};
export type Edge = {
  source: string;
  target: string | null;
  relation: "CALLS" | "READS_FIELD";
  basis: "static" | "contract";
  evidence: string[];
  name: string;
  line: number;
  offset: number;
};
export type Snapshot = {
  pins: Record<string, string>;
  entities: Entity[];
  edges: Edge[];
  proof: Evidence[];
  profile: string;
  issues: string[];
};
export function analyze(root: string, scenario: string): Snapshot {
  if (!["baseline", "edited", "unbound"].includes(scenario))
    throw Error("Unknown profile");
  const manifest = JSON.parse(
    readFileSync(join(root, scenario + ".json"), "utf8"),
  );
  const { pins, binding: b } = manifest;
  const issues: string[] = [];
  const sources = new Map<string, Evidence>();
  for (const repo of ["web", "payments", "decoy"]) {
    const commit = pins[repo];
    if (!/^[a-f0-9]{40}$/.test(commit)) throw Error("Invalid pin");
    const git = (...args: string[]) =>
      execFileSync("git", ["--no-replace-objects", ...args], {
        cwd: join(root, repo),
        encoding: "utf8",
        timeout: 5000,
        maxBuffer: 1048576,
      });
    const tree = git("ls-tree", "-rz", commit).split("\0").filter(Boolean);
    for (const item of tree) {
      const [meta, path] = item.split("\t");
      if (path === "route.json") continue;
      if (
        !meta.startsWith("100644 blob ") ||
        !/^([\w-]+\/)*[\w-]+\.ts$/.test(path)
      ) {
        issues.push(repo);
        continue;
      }
      const excerpt = git("cat-file", "blob", meta.split(" ")[2]);
      if (excerpt.length > 8192) {
        issues.push(repo);
        continue;
      }
      const e = {
        id: hash([repo, commit, path]),
        repository: repo,
        commit,
        path,
        firstLine: 1,
        lastLine: excerpt.split(/\r?\n/).length,
        excerpt,
      };
      sources.set("/" + repo + "/" + path, e);
    }
  }
  const mapped =
    b &&
    b.registry === "fixture.invalid" &&
    b.version === "1.0.0" &&
    b.consumer === "web" &&
    b.provider === "payments" &&
    b.revision === pins.payments &&
    b.package === "@shop/payments-v1" &&
    b.export === "Payment" &&
    b.file === "api/payment.ts";
  return analyzeFiles(
    sources,
    pins,
    issues,
    manifest,
    (name, from) =>
      mapped && name === b.package && from.startsWith("/web/")
        ? "/payments/" + b.file
        : undefined,
    (_src, dst, name) => !!mapped && dst.label === b.export + "." + name,
  );
}

export function analyzeFiles(
  sources: Map<string, Evidence>,
  pins: Record<string, string>,
  issues: string[],
  manifest: unknown,
  resolve: (name: string, from: string) => string | undefined,
  permits: (src: Entity, dst: Entity, name: string) => boolean,
  local = false,
): Snapshot {
  const proof = [...sources.values()],
    entities: Entity[] = [],
    edges: Edge[] = [];
  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    strict: true,
    types: [],
    lib: ["lib.es5.d.ts"],
    noEmit: true,
    moduleDetection: ts.ModuleDetectionKind.Force,
  };
  const host = ts.createCompilerHost(options);
  const base = host.getSourceFile;
  host.getSourceFile = (p, v) =>
    sources.has(p)
      ? ts.createSourceFile(p, sources.get(p)!.excerpt, v, true)
      : p.startsWith(
            ts
              .getDefaultLibFilePath(options)
              .replace(/[^/\\]+$/, "")
              .replaceAll("\\", "/"),
          )
        ? base(p, v)
        : undefined;
  host.resolveModuleNames = (names, from) =>
    names.map((name) => {
      const path = resolve(name, from);
      return path && sources.has(path)
        ? { resolvedFileName: path, extension: ts.Extension.Ts }
        : undefined;
    });
  const program = ts.createProgram([...sources.keys()], options, host);
  const checker = program.getTypeChecker();
  const registry = new Map<ts.Node, Entity>();
  const functions: ts.FunctionDeclaration[] = [];
  const line = (n: ts.Node) =>
    n.getSourceFile().getLineAndCharacterOfPosition(n.getStart()).line + 1;
  for (const [path, e] of sources) {
    const file = program.getSourceFile(path)!;
    if (
      program.getSyntacticDiagnostics(file).length ||
      program.getSemanticDiagnostics(file).length
    )
      issues.push(e.repository);
    function add(node: ts.Node, label: string, field: boolean, entry: boolean) {
      const entity = {
        id: hash([e.id, node.getStart(), label]),
        label,
        repository: e.repository,
        evidence: e.id,
        entry,
        field,
        line: line(node),
      };
      registry.set(node, entity);
      entities.push(entity);
    }
    for (const n of file.statements) {
      if (ts.isInterfaceDeclaration(n))
        for (const m of n.members)
          if (ts.isPropertySignature(m))
            add(m, n.name.text + "." + m.name.getText(), true, false);
      if (ts.isFunctionDeclaration(n) && n.name && n.body) {
        add(
          n,
          n.name.text,
          false,
          !!n.modifiers?.some((x) => x.kind === ts.SyntaxKind.ExportKeyword),
        );
        functions.push(n);
      }
    }
  }
  for (const fn of functions) {
    const src = registry.get(fn)!;
    function walk(n: ts.Node) {
      if (ts.isFunctionLike(n)) return;
      const call = ts.isCallExpression(n) && ts.isIdentifier(n.expression);
      const read =
        ts.isPropertyAccessExpression(n) &&
        !ts.isDeleteExpression(n.parent) &&
        !(
          ts.isBinaryExpression(n.parent) &&
          n.parent.left === n &&
          n.parent.operatorToken.kind === ts.SyntaxKind.EqualsToken
        ) &&
        !(ts.isCallExpression(n.parent) && n.parent.expression === n);
      if (call || read) {
        const symbolNode = ts.isPropertyAccessExpression(n)
          ? n.name
          : n.expression;
        let sym = checker.getSymbolAtLocation(symbolNode);
        if (sym && sym.flags & ts.SymbolFlags.Alias)
          sym = checker.getAliasedSymbol(sym);
        const declarations = sym?.declarations ?? [];
        const dst =
          declarations.length === 1 ? registry.get(declarations[0]) : undefined;
        const name = symbolNode.getText();
        const confirmed =
          dst &&
          dst.field === read &&
          (!local ||
            (!issues.includes(src.repository) &&
              !issues.includes(dst.repository) &&
              permits(src, dst, name))) &&
          (!read ||
            (!checker.getTypeAtLocation(n.expression).isUnion() &&
              permits(src, dst, name)))
            ? dst
            : undefined;
        if (read || confirmed)
          edges.push({
            source: src.id,
            target: confirmed?.id ?? null,
            relation: call ? "CALLS" : "READS_FIELD",
            basis: call ? "static" : "contract",
            evidence: [
              ...new Set([
                src.evidence,
                ...(confirmed ? [confirmed.evidence] : []),
              ]),
            ],
            name,
            line: line(n),
            offset: n.getStart(),
          });
      }
      ts.forEachChild(n, walk);
    }
    walk(fn.body!);
  }
  return {
    pins,
    proof,
    entities,
    edges,
    profile: hash([manifest, ts.version]),
    issues: [...new Set(issues)],
  };
}
