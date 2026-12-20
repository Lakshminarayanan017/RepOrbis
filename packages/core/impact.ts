import type { Snapshot, Edge } from "../../apps/worker/index.ts";
export function report(s: Snapshot, target: string, max: number) {
  const nodes = new Map(s.entities.map((n) => [n.id, n]));
  const inbound = new Map<string, Edge[]>();
  for (const edge of s.edges) {
    if (!edge.target) continue;
    const list = inbound.get(edge.target) ?? [];
    list.push(edge);
    inbound.set(edge.target, list);
  }
  const reasons = new Set<string>();
  if (s.issues.length) reasons.add("unsupported");
  const name = nodes.get(target)!.label.split(".").pop();
  const ambiguous = [
    ...new Set(
      s.edges
        .filter((e) => !e.target && e.name === name)
        .flatMap((e) => e.evidence),
    ),
  ];
  if (ambiguous.length) reasons.add("ambiguous");
  const queue = [{ id: target, path: [] as Edge[], cost: 0 }];
  const seen = new Map<string, number>();
  let reached = 0;
  const findings = new Map();
  while (queue.length) {
    const { id, path, cost } = queue.shift()!;
    if ((seen.get(id) ?? Infinity) <= cost) continue;
    seen.set(id, cost);
    reached = Math.max(reached, cost);
    if (path.length && nodes.get(id)!.entry && !findings.has(id))
      findings.set(id, {
        consumer: id,
        exposure: "unknown",
        path: path.map(({ source, target, relation, basis, evidence }) => ({
          source,
          target,
          relation,
          basis,
          evidence,
        })),
      });
    for (const e of inbound.get(id) ?? []) {
      const next =
        cost +
        Number(nodes.get(e.source)!.repository !== nodes.get(id)!.repository);
      if (next > max) {
        reasons.add("depth");
        continue;
      }
      queue.push({ id: e.source, path: [e, ...path], cost: next });
    }
  }
  return {
    scope: "authorized",
    requestedCrossings: max,
    reachedCrossings: reached,
    reasons: [...reasons],
    ...(ambiguous.length ? { ambiguousEvidence: ambiguous } : {}),
    findings: [...findings.values()],
  };
}
