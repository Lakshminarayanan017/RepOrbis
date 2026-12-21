import type { WorkspaceGraph, Repo } from "./workspace-graph";
type Spec = WorkspaceGraph["specs"][number];
type Operation = Spec["operations"][number];
type Declaration = { spec: Spec; op: Operation };
type Row = {
  repo: Repo;
  name: string;
  declared: Declaration[];
  routes: number[];
};
export function status(row: Row) {
  if (row.declared.length > 1 || row.routes.length > 1) return "Ambiguous";
  if (!row.declared.length) return "Route only";
  if (!row.routes.length) return "Contract only";
  return "Paired";
}
function signature(name: string, contract: boolean) {
  const parameter = contract ? /^\{[a-zA-Z_]\w*\}$/ : /^:[a-zA-Z_]\w*$/;
  return name
    .split("/")
    .map((p) => (parameter.test(p) ? "{}" : p))
    .join("/");
}
export function serviceIndex(g: WorkspaceGraph) {
  const rows = new Map<string, Row>();
  function get(repo: Repo, name: string, contract: boolean) {
    const key = JSON.stringify([repo.name, signature(name, contract)]);
    if (!rows.has(key)) rows.set(key, { repo, name, declared: [], routes: [] });
    return rows.get(key)!;
  }
  for (const spec of g.specs)
    for (const op of spec.operations) {
      if (/(^|\/)[:*]|[{}]/.test(op.path.replace(/\{[a-zA-Z_]\w*\}/g, ""))) {
        // Unsupported patterns cannot serve as proof of a local route.
        rows.set(
          JSON.stringify([spec.repo.name, spec.file, op.path, op.method]),
          {
            repo: spec.repo,
            name: op.method + " " + op.path,
            declared: [{ spec, op }],
            routes: [],
          },
        );
        continue;
      }
      get(spec.repo, op.method + " " + op.path, true).declared.push({
        spec,
        op,
      });
    }
  for (const node of g.nodes)
    if (node.kind === "route")
      get(node.repo, node.name, false).routes.push(node.id);
  const requests = new Map<number, WorkspaceGraph["http"]>();
  for (const e of g.http) {
    if (!requests.has(e.to)) requests.set(e.to, []);
    requests.get(e.to)!.push(e);
  }
  const consumers = (row: Row) =>
    row.routes.length === 1 && status(row) !== "Ambiguous"
      ? (requests.get(row.routes[0]) ?? [])
      : [];
  return { rows: [...rows.values()], consumers };
}

// Show one shortest intra-repository call path for each reachable data site.
// An ORM invocation cannot prove that rows flowed into an HTTP response.
export function handlerEvidence(g: WorkspaceGraph, row: Row) {
  const root = row.routes[0];
  const handlers =
    status(row) === "Ambiguous" || root === undefined
      ? []
      : g.structural
          .filter((e) => e.from === root && e.kind === "handler candidate")
          .map((e) => e.to);
  const paths = new Map<number, number[]>();
  const calls = new Map<number, number[]>();
  for (const e of g.edges) {
    if (
      e.kind !== "calls" ||
      g.nodes[e.from].repo !== row.repo ||
      g.nodes[e.to].repo !== row.repo
    )
      continue;
    if (!calls.has(e.from)) calls.set(e.from, []);
    calls.get(e.from)!.push(e.to);
  }
  let limited = false;
  const queue = [...new Set(handlers)];
  for (const h of queue) paths.set(h, [h]);
  for (const id of queue) {
    const path = paths.get(id)!;
    for (const next of calls.get(id) ?? []) {
      if (paths.has(next)) continue;
      if (path.length > 6 || paths.size >= 500) {
        limited = true;
        continue;
      }
      paths.set(next, [...path, next]);
      queue.push(next);
    }
  }
  const sites = g.database
    .filter((d) => paths.has(d.caller))
    .map((d) => ({ ...d, path: paths.get(d.caller)! }))
    .sort((a, b) => a.path.length - b.path.length);
  return { handlers, sites, limited };
}
