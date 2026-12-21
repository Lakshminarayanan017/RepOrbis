import type { CodeMap } from "../../api/discovery";

type Edge = CodeMap["edges"][number];
type Step = { edge: Edge; distance: number };
type Graph = Pick<CodeMap, "nodes" | "edges">;

// The graph holds caller -> declaration and importer -> imported file.
// Walk in reverse. Never promote containment or a route registration to a call.
export function traceImpact(map: Graph, root: number) {
  const files = map.nodes[root].kind === "file";
  const certain = files ? "imports" : "calls";
  const tentative = files ? "require candidate" : "call candidate";
  const incoming = new Map<number, Edge[]>();
  for (const edge of map.edges) {
    if (edge.kind !== certain && edge.kind !== tentative) continue;
    const bucket = incoming.get(edge.to) ?? [];
    bucket.push(edge);
    incoming.set(edge.to, bucket);
  }
  function walk(includeCandidates: boolean) {
    const routes = new Map<number, Step>();
    const queue = [root];
    for (const node of queue) {
      const distance = (routes.get(node)?.distance ?? 0) + 1;
      for (const edge of incoming.get(node) ?? []) {
        if (!includeCandidates && edge.kind !== certain) continue;
        if (edge.from === root || routes.has(edge.from)) continue;
        routes.set(edge.from, { edge, distance });
        queue.push(edge.from);
      }
    }
    return routes;
  }
  // Keep both predecessor trees. A shorter speculative shortcut must never
  // replace a longer fully static path, even midway through another path.
  const fixed = walk(false),
    all = walk(true);
  const rows = Array.from(all, ([id, mixed]) => ({
    id,
    candidate: !fixed.has(id),
    distance: (fixed.get(id) ?? mixed).distance,
  })).sort(
    (a, b) =>
      a.distance - b.distance ||
      Number(a.candidate) - Number(b.candidate) ||
      a.id - b.id,
  );
  function path(id: number) {
    const tree = fixed.has(id) ? fixed : all;
    const steps: Edge[] = [];
    for (let step = tree.get(id); step; step = tree.get(step.edge.to))
      steps.push(step.edge);
    return steps;
  }
  return { rows, path, files };
}
