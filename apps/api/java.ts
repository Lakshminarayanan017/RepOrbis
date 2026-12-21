import { execFile } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { CodeFacts } from "./discovery.ts";
import { appendGraph, type LanguageFacts } from "./language-facts.ts";

type Source = { path: string; text: string };
type Unit = { pkg: string; file: string; id: number; imports: string[] };
type Method = {
  id: number;
  body: boolean;
  isStatic: boolean;
  inheritable: boolean;
};
type Type = {
  unit: Unit;
  id: number;
  name: string;
  role: string;
  isInterface: boolean;
  bases: string[];
  parent?: string;
  methods: Map<string, Method | null>;
};
const worker = fileURLToPath(
  new URL("../worker/JavaGraph.java", import.meta.url),
);
function records(files: Source[]) {
  const java =
    process.env.REPORBIS_JAVA ||
    (process.env.JAVA_HOME
      ? join(process.env.JAVA_HOME, "bin", "java")
      : "java");
  const env = { ...process.env };
  for (const k of Object.keys(env))
    if (
      /^(CLASSPATH|JAVA_TOOL_OPTIONS|JDK_JAVA_OPTIONS|_JAVA_OPTIONS)$/i.test(k)
    )
      delete env[k];
  return new Promise<string>((resolve, reject) => {
    const child = execFile(
      java,
      ["-Xmx256m", "-XX:-UsePerfData", "--source", "17", worker],
      {
        windowsHide: true,
        timeout: 30000,
        encoding: "utf8",
        maxBuffer: 8 * 1024 * 1024,
        env,
      },
      (error, stdout) =>
        error ? reject(Error("Java parser unavailable")) : resolve(stdout),
    );
    child.stdin?.on("error", () => reject(Error("Java parser stopped")));
    child.stdin?.end(
      files.map((f) => Buffer.from(f.text).toString("base64") + "\n").join(""),
    );
  });
}
function routePath(prefix: string, path: string) {
  const parts = [prefix, path].filter(Boolean).map((p) => p.replace(/^\//, ""));
  if (parts.length === 2) parts[0] = parts[0].replace(/\/$/, "");
  const url = "/" + parts.join("/");
  if (url.length > 140 || url.includes("//")) return;
  const normalized = [];
  for (const part of url.split("/")) {
    if (/^\{[A-Za-z_]\w*\}$/.test(part))
      normalized.push(":" + part.slice(1, -1));
    else if (/^[\w.-]*$/.test(part) && part !== "." && part !== "..")
      normalized.push(part);
    else return;
  }
  return normalized.join("/");
}
function register<T>(map: Map<string, T | null>, key: string, value: T) {
  map.set(key, map.has(key) ? null : value);
}
export async function javaGraph(
  files: Source[],
  paths: string[],
  outline = false,
  nodeLimit = 10000,
  edgeLimit = 22000,
) {
  const facts: LanguageFacts = {
    nodes: [],
    edges: [],
    imports: [],
    invalid: [],
    omitted: 0,
    unresolvedCalls: 0,
    unresolvedImports: 0,
    reasons: {},
    scopes: {},
  };
  if (!files.length) return facts;
  const types = new Map<string, Type | null>(),
    all: Type[] = [];
  const imports: { unit: Unit; name: string; line: number }[] = [];
  const calls: {
    type: Type;
    from: number;
    receiver: string;
    key: string;
    line: number;
  }[] = [];
  let unit: Unit,
    type: Type,
    method: Method,
    seen = 0;
  function add(kind: string, name: string, line: number, role?: string) {
    if (facts.nodes.length >= nodeLimit) {
      facts.omitted++;
      return -1;
    }
    const id = facts.nodes.length;
    facts.nodes.push({
      id,
      kind,
      name: name.slice(0, 160),
      line,
      file: unit.file,
      ...(role ? { role } : {}),
    });
    return id;
  }
  function edge(from: number, to: number, kind: string, line: number) {
    if (from < 0 || to < 0 || facts.edges.length >= edgeLimit) {
      facts.omitted++;
      return;
    }
    facts.edges.push({ from, to, kind, line });
  }
  for (const row of (await records(files)).split(/\r?\n/)) {
    if (!row) continue;
    const [tag, ...fields] = row.split("\t");
    const [a, b, c, d, isStatic, inheritable] = fields.map((f) =>
      Buffer.from(f, "base64").toString("utf8"),
    );
    switch (tag) {
      case "invalid":
        seen++;
        facts.invalid.push(files[+a].path);
        break;
      case "file":
        seen++;
        unit = { file: files[+a].path, pkg: b, id: -1, imports: [] };
        unit.id = add("file", unit.file.split("/").at(-1)!, 1);
        break;
      case "import":
        unit!.imports.push(a);
        imports.push({ unit: unit!, name: a, line: +b });
        break;
      case "type": {
        const id = add("class", a, +b, c);
        type = {
          unit: unit!,
          id,
          name: a,
          role: c,
          isInterface: d === "true",
          bases: [],
          methods: new Map(),
        };
        all.push(type);
        register(types, [unit!.pkg, a].filter(Boolean).join("."), type);
        edge(unit!.id, id, "defines", +b);
        break;
      }
      case "parent":
        type!.parent = a;
        break;
      case "base":
        type!.bases.push(a);
        break;
      case "method": {
        const id = add(
          "method",
          type!.name + "." + (a === "<init>" ? type!.name : a),
          +b,
          type!.role,
        );
        method = {
          id,
          body: d === "true",
          isStatic: isStatic === "true",
          inheritable: inheritable === "true",
        };
        register(type!.methods, a + "/" + c, method);
        edge(type!.id, id, "defines", +b);
        break;
      }
      case "route": {
        const url = routePath(b, c);
        if (!url || !method!.body) {
          facts.omitted++;
          break;
        }
        const id = add("route", a + " " + url, +d, "controller");
        edge(unit!.id, id, "route candidate", +d);
        edge(id, method!.id, "handler candidate", +d);
        break;
      }
      case "call":
        calls.push({
          type: type!,
          from: method!.id,
          receiver: a,
          key: b + "/" + c,
          line: +d,
        });
        break;
      case "skip":
        facts.omitted++;
        break;
      default:
        throw Error("Unexpected Java record");
    }
  }
  if (seen !== files.length) throw Error("Incomplete Java parse");
  function resolve(u: Unit, name: string) {
    if (!name) return;
    if (name.includes(".")) return types.get(name);
    const explicit = u.imports.filter((p) => p.endsWith("." + name));
    if (explicit.length)
      return explicit.length === 1 ? types.get(explicit[0]) : undefined;
    const local = [u.pkg, name].filter(Boolean).join(".");
    if (types.has(local)) return types.get(local);
    const matches = u.imports
      .filter((p) => p.endsWith(".*"))
      .map((p) => p.slice(0, -1) + name)
      .filter((p) => types.has(p));
    if (matches.length === 1) return types.get(matches[0]);
  }
  const implementations = new Map<Type, Type | null>();
  for (const t of all)
    if (!t.isInterface)
      for (const base of t.bases) {
        const parent = resolve(t.unit, base);
        if (parent?.isInterface)
          implementations.set(parent, implementations.has(parent) ? null : t);
      }
  for (const { unit: u, name, line } of imports) {
    const dest = types.get(name);
    if (dest) edge(u.id, dest.unit.id, "imports", line);
    else facts.unresolvedImports++;
    if (outline && facts.imports.length < 201) {
      const suffix = name.replaceAll(".", "/") + ".java";
      facts.imports.push({
        line,
        specifier: name,
        candidates: paths
          .filter((p) => p === suffix || p.endsWith("/" + suffix))
          .slice(0, 10),
      });
    }
  }
  const stats = (facts.scopes.Java = { resolved: 0, unresolved: 0 });
  for (const { type: t, receiver, key, line, from } of calls) {
    const self = receiver === "this";
    const qualified = receiver.startsWith("#");
    const declared = self
      ? t
      : resolve(t.unit, qualified ? receiver.slice(1) : receiver);
    let target = declared?.methods.get(key);
    // A null entry means ambiguous overloads. Never fall through to a parent.
    let inherited = false;
    if (self && target === undefined && t.parent) {
      const parent = resolve(t.unit, t.parent);
      const candidate = parent?.methods.get(key);
      if (parent !== t && candidate?.inheritable && !candidate.isStatic) {
        target = candidate;
        inherited = true;
      }
    }
    if (
      declared?.isInterface &&
      target &&
      !target.body &&
      implementations.has(declared)
    ) {
      const impl = implementations.get(declared);
      target = impl?.methods.get(key);
    }
    if (
      target &&
      (!qualified || target.isStatic) &&
      (target.body || declared?.role === "repository")
    ) {
      edge(
        from,
        target.id,
        (self && !inherited) || qualified ? "calls" : "call candidate",
        line,
      );
      stats.resolved++;
    } else {
      stats.unresolved++;
      facts.unresolvedCalls++;
      const reason = (facts.reasons["Java call without unique target"] ??= {
        count: 0,
        examples: [],
      });
      reason.count++;
      if (reason.examples.length < 3)
        reason.examples.push({ file: t.unit.file, line });
    }
  }
  return facts;
}
export async function mergeJava(
  facts: CodeFacts,
  files: Source[],
  paths: string[],
) {
  if (!files.length) return;
  appendGraph(
    facts,
    await javaGraph(
      files,
      paths,
      false,
      10000 - facts.nodes.length,
      22000 - facts.edges.length,
    ),
  );
}
