import { eventIndex } from "./event-index.ts";
import { routeIndex } from "./route-index.ts";
import type { CodeMap } from "../../api/discovery";
import type { Review } from "./topology";
import { pairCalls, lockState } from "./function-links.ts";
import { traceImpact } from "./impact.ts";

export type Repo = Review["results"][number];
type Node = CodeMap["nodes"][number] & { repo: Repo };
type Edge = CodeMap["edges"][number] & { pkg?: string; pin?: string };
export function combine(review: Review, maps: Map<string, CodeMap>) {
  const nodes: Node[] = [],
    edges: Edge[] = [];
  const offsets = new Map<string, number>();
  const structural: Edge[] = [];
  const exportsByRepo: {
    repo: Repo;
    path: string;
    key: string;
    format: string;
    target: number;
    signature?: string;
  }[] = [];
  const routes = routeIndex();
  const targets = new Set<number>();
  const specs: (CodeMap["contracts"]["specs"][number] & { repo: Repo })[] = [];
  const models: (NonNullable<CodeMap["schema"]>["models"][number] & {
    repo: Repo;
  })[] = [];
  const incompleteSchemas = new Set<string>();
  let schemaGaps = 0;
  const database: CodeMap["database"] = [];
  let contractGaps = 0;
  let partial = 0,
    conflicts = 0,
    unresolved = 0,
    crossings = 0;
  for (const repo of review.results) {
    const map = maps.get(repo.name);
    if (!map) continue;
    const offset = nodes.length;
    offsets.set(repo.name, offset);
    for (const entry of map.packageExports ?? [])
      exportsByRepo.push({
        repo,
        path: entry.path,
        key: entry.key,
        format: entry.format,
        signature: entry.signature,
        target: offset + entry.id,
      });
    for (const spec of map.contracts?.specs ?? []) {
      specs.push({ ...spec, repo });
      contractGaps += spec.skipped;
    }
    contractGaps +=
      (map.contractSkipped ?? 0) +
      (map.contractFailed?.length ?? 0) +
      (map.contracts?.rejected.length ?? 0) +
      (map.contracts?.omitted ?? 0);
    const gaps =
      (map.schemaSkipped ?? 0) +
      (map.schemaFailed?.length ?? 0) +
      (map.schema?.gaps ?? 0);
    schemaGaps += gaps;
    if (gaps || map.truncated || map.skipped.limit)
      incompleteSchemas.add(repo.name);
    for (const model of map.schema?.models ?? [])
      models.push({ ...model, repo });
    for (const access of map.database ?? [])
      database.push({ ...access, caller: access.caller + offset });
    if (
      map.failed.length ||
      map.invalid.length ||
      map.truncated ||
      map.unscanned ||
      map.oversized ||
      map.omitted ||
      map.skipped.limit
    )
      partial++;
    unresolved += map.unresolvedCalls;
    for (const n of map.nodes) {
      nodes.push({ ...n, repo, id: offset + n.id });
      if (n.kind === "route") routes.add(n.name, offset + n.id);
    }
    for (const e of map.edges)
      if (e.kind === "calls" || e.kind === "call candidate")
        edges.push({ ...e, from: offset + e.from, to: offset + e.to });
      else structural.push({ ...e, from: offset + e.from, to: offset + e.to });
  }
  let ambiguousRequests = 0,
    unmatchedRequests = 0;
  const http: Edge[] = [];
  const requestGaps: (CodeMap["requests"][number] & { reason: string })[] = [];
  for (const [name, map] of maps) {
    const offset = offsets.get(name);
    if (offset === undefined) continue;
    for (const req of map.requests ?? []) {
      const to = routes.get(req.signature);
      if (to == null) {
        if (to === null) ambiguousRequests++;
        else unmatchedRequests++;
        requestGaps.push({
          ...req,
          caller: offset + req.caller,
          reason:
            to === null ? "Multiple matching routes" : "No matching route",
        });
      } else
        http.push({
          from: offset + req.caller,
          to,
          line: req.line,
          kind: "HTTP candidate",
        });
    }
  }
  for (const edge of review.edges) {
    const from = maps.get(edge.from),
      to = maps.get(edge.to);
    const pkg = review.results.find((r) => r.name === edge.to)?.evidence;
    if (!from || !to || !pkg) continue;
    const lock = lockState(from, edge.pkg, pkg.version);
    if (lock === "conflict") conflicts++;
    for (const pair of pairCalls(from, to, edge, pkg.entry, pkg.version)) {
      const id = offsets.get(edge.to)! + pair.target.id;
      targets.add(id);
      crossings++;
      edges.push({
        from: offsets.get(edge.from)! + pair.caller.id,
        to: id,
        line: pair.line,
        kind: "call candidate",
        pkg: edge.pkg,
        pin: lock === "matches" ? pkg.version : undefined,
      });
    }
  }
  return {
    nodes,
    exportsByRepo,
    edges,
    events: eventIndex(maps, offsets),
    targets: [...targets],
    partial,
    conflicts,
    unresolved,
    crossings,
    structural,
    http,
    requestGaps,
    ambiguousRequests,
    unmatchedRequests,
    specs,
    database,
    models,
    schemaGaps,
    incompleteSchemas,
    contractGaps,
  };
}
export type WorkspaceGraph = ReturnType<typeof combine>;
export function workspaceImpact(graph: WorkspaceGraph, root: number) {
  const impact = traceImpact(graph, root);
  // Keep predecessor pointers. Do not expand every path on a long chain.
  return { ...impact, path: (id: number) => impact.path(id) as Edge[] };
}
export async function loadWorkspace(
  review: Review,
  signal: AbortSignal,
  progress: (s: string) => void,
  stats = { hits: 0, reused: 0 },
) {
  const eligible = review.results.filter((r) => r.sha);
  if (!eligible.length) throw Error("No public revisions available.");
  const maps = new Map<string, CodeMap>();
  for (const [i, r] of eligible.entries()) {
    progress("Scanning " + (i + 1) + " of " + eligible.length + " · " + r.name);
    const response = await fetch("/account/discovery", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        url: "https://github.com/" + r.name,
        sha: r.sha,
        graph: true,
      }),
    });
    if (!response.ok)
      throw Error(
        response.status === 429
          ? "Scan busy or GitHub rate limited. Retry later."
          : "Unable to recheck " + r.name + ". Workspace links withheld.",
      );
    const data = await response.json();
    if (
      data.name !== r.name ||
      (r.repositoryId !== undefined && r.repositoryId !== data.repositoryId) ||
      data.sha !== r.sha ||
      !data.map?.packageCalls ||
      !data.map.packageExports
    )
      throw Error(
        "Unexpected revision or API version. Workspace links withheld.",
      );
    stats.hits += Number(!!data.scan?.hit);
    stats.reused += data.scan?.reused ?? 0;
    maps.set(r.name, data.map);
  }
  signal.throwIfAborted();
  return combine(review, maps);
}
