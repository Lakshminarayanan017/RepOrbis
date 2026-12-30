import { posix } from "node:path";
import { inventory, pin, scopedRules, type Selection } from "./git.ts";
import { analyzeFiles, hash, type Evidence } from "../worker/index.ts";
import { report } from "../../packages/core/impact.ts";

export type Link = {
  from: string;
  to: string;
  name: string;
  status: "candidate" | "linked" | "ambiguous" | "version mismatch";
};
export type Analysis = ReturnType<typeof scan>;

export function scan(selection: Selection[], links: string[] = []) {
  if (!selection.length || selection.length > 12)
    throw Error("Select 1 to 12 local repositories");
  const repos = selection.map(pin).sort((a, b) => a.id.localeCompare(b.id));
  if (
    new Set(repos.map((r) => r.id)).size !== repos.length ||
    new Set(repos.map((r) => r.cwd)).size !== repos.length
  )
    throw Error("Duplicate repository or alias");
  const sources = new Map<string, Evidence>();
  const packages = repos.map((r) => inventory(r, sources));
  if (sources.size > 500)
    throw Error("Workspace limit is 500 small TypeScript files");
  const pins = Object.fromEntries(repos.map((r) => [r.id, r.commit]));
  const matches: Link[] = [];
  const bindings = new Map<string, string>();
  const pending = new Set(links);
  for (const consumer of packages) {
    for (const [name, version] of Object.entries(consumer.dependencies)) {
      const providers = packages.filter(
        (p) => p.id !== consumer.id && p.packageName === name,
      );
      for (const provider of providers) {
        const pair = consumer.id + ":" + provider.id;
        const exact = /^\d+\.\d+\.\d+$/.test(version);
        const mismatch = exact && provider.version !== version;
        const requested = pending.has(pair);
        if (requested) {
          if (!exact || mismatch)
            throw Error(
              "Explicit links require an exact matching npm version for " +
                pair,
            );
          const entry = "/" + provider.id + "/" + provider.entry;
          if (!provider.entry || !sources.has(entry))
            throw Error(
              "Link requires a root package types or main entry pointing to a selected .ts file for " +
                pair,
            );
          const key = consumer.id + ":" + name;
          if (bindings.has(key))
            throw Error("Multiple providers selected for " + key);
          bindings.set(key, entry);
          pending.delete(pair);
        }
        matches.push({
          from: consumer.id,
          to: provider.id,
          name,
          status: requested
            ? "linked"
            : mismatch
              ? "version mismatch"
              : providers.length > 1
                ? "ambiguous"
                : "candidate",
        });
      }
    }
  }
  if (pending.size)
    throw Error("Unknown or undeclared package link " + [...pending][0]);
  const resolve = (name: string, from: string) => {
    const alias = from.split("/")[1];
    if (!name.startsWith(".")) return bindings.get(alias + ":" + name);
    if (!/^\.{1,2}\//.test(name)) return;
    const path = posix.resolve(posix.dirname(from), name);
    if (!path.startsWith("/" + alias + "/")) return;
    return [path, path + ".ts", path + "/index.ts"].find((p) => sources.has(p));
  };
  const issues: string[] = [];
  const snapshot = analyzeFiles(
    sources,
    pins,
    issues,
    { pins, matches },
    resolve,
    (a, b) =>
      a.repository === b.repository ||
      matches.some(
        (m) =>
          m.from === a.repository &&
          m.to === b.repository &&
          m.status === "linked",
      ),
    true,
  );
  const entities = new Map(snapshot.entities.map((n) => [n.id, n]));
  const files = new Map(snapshot.proof.map((p) => [p.id, p.path]));
  const targets = snapshot.entities.filter((n) => n.field);
  if (targets.length > 500 || snapshot.edges.length > 5000)
    throw Error("Local graph exceeds the small workspace limit");
  const findings = targets.map((field) => {
    const result = report(snapshot, field.id, 3);
    return {
      field: field.label,
      repository: field.repository,
      path: files.get(field.evidence)!,
      line: field.line,
      consumers: result.findings.map(
        (f: { consumer: string; path: { source: string }[] }) =>
          f.path.map((step) => {
            const n = entities.get(step.source)!;
            return {
              repository: n.repository,
              label: n.label,
              path: files.get(n.evidence)!,
              line: n.line,
            };
          }),
      ),
      reasons: result.reasons,
    };
  });
  // Keep source text, dependency URLs and file system roots out of the saved report.
  const summaries = packages.map(({ dependencies, entry, ...rest }) => ({
    ...rest,
    analyzed: [...sources.values()].filter((e) => e.repository === rest.id)
      .length,
  }));
  return {
    id: hash([
      repos.map((r) =>
        r.lfs || r.mount || scopedRules().length
          ? [
              r.id,
              r.cwd,
              !!r.lfs,
              r.mount?.parent,
              r.mount?.path,
              ...(r.mount?.ancestors ?? []),
              scopedRules(r.mount),
            ]
          : [r.id, r.cwd],
      ),
    ]),
    pins,
    inventory: summaries,
    matches,
    findings,
    issues: snapshot.issues,
    unresolved: snapshot.edges
      .filter((e) => !e.target)
      .map((e) => {
        const n = entities.get(e.source)!;
        return {
          repository: n.repository,
          path: files.get(n.evidence)!,
          line: e.line,
          field: e.name,
          caller: n.label,
        };
      }),
  };
}
