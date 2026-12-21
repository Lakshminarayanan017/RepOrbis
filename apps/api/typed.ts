import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { LanguageFacts } from "./language-facts.ts";
type Source = { path: string; text: string };
type Decl = {
  scope?: string;
  owner: string;
  name: string;
  arity?: number;
  line: number;
  role?: string;
};
export type Parsed = {
  scope: string;
  types: { name: string; line: number; role?: string }[];
  imports: { specifier: string; line: number }[];
  methods: (Decl & { calls: (Decl & { unknown: boolean })[] })[];
  routes: (Decl & { path: string; verb: string })[];
  skipped: number;
} | null;
export function csharp(files: Source[]) {
  return new Promise<Parsed[]>((resolve, reject) => {
    const child = execFile(
      process.env.REPORBIS_PWSH || "pwsh",
      [
        "-NoProfile",
        "-NonInteractive",
        "-File",
        fileURLToPath(new URL("../worker/csharp.ps1", import.meta.url)),
      ],
      {
        timeout: 30000,
        maxBuffer: 8388608,
        windowsHide: true,
        encoding: "utf8",
      },
      (error, out) => {
        if (error) return reject(error);
        try {
          resolve(JSON.parse(out));
        } catch (e) {
          reject(e);
        }
      },
    );
    child.stdin?.on("error", reject);
    child.stdin?.end(JSON.stringify(files));
  });
}
export function typedGraph(
  language: "Go" | "C#",
  files: Source[],
  units: Parsed[],
  nodeLimit = 10000,
  edgeLimit = 22000,
) {
  if (units.length !== files.length) throw Error("Incomplete parse");
  const stats = { resolved: 0, unresolved: 0 };
  const graph: LanguageFacts = {
    nodes: [],
    edges: [],
    invalid: [],
    omitted: 0,
    unresolvedCalls: 0,
    unresolvedImports: 0,
    imports: [],
    scopes: { [language]: stats },
    reasons: {},
  };
  function add(
    file: string,
    kind: string,
    name: string,
    line: number,
    role?: string,
  ) {
    if (graph.nodes.length >= nodeLimit || name.length > 160) {
      graph.omitted++;
      return -1;
    }
    const id = graph.nodes.length;
    graph.nodes.push({ id, file, kind, name, line, ...(role ? { role } : {}) });
    return id;
  }
  function edge(from: number, to: number, kind: string, line: number) {
    if (from < 0 || to < 0 || graph.edges.length >= edgeLimit) {
      graph.omitted++;
      return;
    }
    graph.edges.push({ from, to, kind, line });
  }
  const defs = new Map<string, number | null>(),
    ids = new Map<Decl, number>(),
    roots: number[] = [];
  const key = (d: Decl, scope: string) =>
    JSON.stringify([d.scope ?? scope, d.owner, d.name, d.arity ?? 0]);
  for (const [i, u] of units.entries()) {
    const file = files[i].path;
    if (!u) {
      graph.invalid.push(file);
      continue;
    }
    const root = (roots[i] = add(file, "file", file.split("/").at(-1)!, 1));
    graph.omitted += u.skipped;
    for (const imp of u.imports) {
      graph.unresolvedImports++;
      if (graph.imports.length < 201 && imp.specifier.length <= 256)
        graph.imports.push({ ...imp, candidates: [] });
    }
    for (const type of u.types)
      edge(
        root,
        add(file, "class", type.name, type.line, type.role),
        "defines",
        type.line,
      );
    for (const m of u.methods) {
      const id = add(
        file,
        m.owner ? "method" : "function",
        m.owner ? m.owner + "." + m.name : m.name,
        m.line,
        m.role,
      );
      ids.set(m, id);
      edge(root, id, "defines", m.line);
      const k = key(m, u.scope);
      defs.set(k, defs.has(k) ? null : id);
    }
  }
  for (const [i, u] of units.entries()) {
    if (!u) continue;
    const file = files[i].path;
    for (const m of u.methods)
      for (const c of m.calls) {
        const to = c.unknown ? null : defs.get(key(c, m.scope ?? u.scope));
        if (to == null || to < 0) {
          stats.unresolved++;
          graph.unresolvedCalls++;
          const reason = (graph.reasons[
            language + " call without unique target"
          ] ??= { count: 0, examples: [] });
          reason.count++;
          if (reason.examples.length < 3)
            reason.examples.push({ file, line: c.line });
        } else {
          stats.resolved++;
          edge(ids.get(m)!, to, "call candidate", c.line);
        }
      }
    for (const r of u.routes) {
      const path = r.path.replace(/\{([a-zA-Z_]\w*)\}/g, ":$1");
      const to = defs.get(key(r, u.scope));
      if (
        to == null ||
        to < 0 ||
        path.length > 140 ||
        !/^\/(?:[\w.-]+|:\w+)?(?:\/(?:[\w.-]+|:\w+))*\/?$/.test(path) ||
        path.includes("//") ||
        path.split("/").some((p) => p === "." || p === "..")
      ) {
        graph.omitted++;
        continue;
      }
      const id = add(file, "route", r.verb + " " + path, r.line);
      edge(roots[i], id, "route candidate", r.line);
      edge(id, to, "handler candidate", r.line);
    }
  }
  return graph;
}
