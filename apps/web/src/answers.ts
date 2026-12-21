import type { WorkspaceGraph } from "./workspace-graph.ts";
import { links, type Proof } from "./revisions.ts";

// Local nearest-neighbour classifier. Only the graph supplies answer content.
const training = {
  callers: [
    "who calls this",
    "what calls this method",
    "which code uses this",
    "which services use this",
    "what uses this function",
    "which services depend on it",
    "show upstream callers",
    "list callers",
    "where is this used",
    "what invokes it",
    "who invokes it",
    "show incoming requests",
    "who consumes this",
  ],
  dependencies: [
    "what does it call",
    "which functions does it call",
    "show dependencies",
    "list downstream dependencies",
    "what services does this use",
    "show downstream calls",
    "which functions are invoked",
    "show outgoing requests",
    "where does this send messages",
  ],
  data: [
    "which database tables are accessed",
    "show model reads and writes",
    "what data does this write",
    "which records are read",
    "show database operations",
    "which models are accessed",
    "show database writes",
    "show database reads",
    "what does this store",
    "which models does this access",
  ],
  impact: [
    "what breaks if removed",
    "show impact of removing this",
    "which callers are affected",
    "what depends on this transitively",
    "show blast radius",
    "what is the impact",
    "who is affected by removal",
    "what could break",
    "who is impacted by this change",
  ],
};
type Intent = keyof typeof training;
function tokens(q: string) {
  return new Set(
    (q.toLowerCase().match(/[a-z]+/g) ?? []).filter(
      (w) =>
        ![
          "a",
          "an",
          "the",
          "it",
          "this",
          "that",
          "is",
          "are",
          "i",
          "me",
          "please",
          "can",
          "you",
          "show",
          "function",
          "to",
          "my",
          "all",
          "its",
          "of",
          "if",
          "be",
          "would",
        ].includes(w),
    ),
  );
}
const examples = (Object.keys(training) as Intent[]).flatMap((k) =>
  training[k].map((q) => ({ k, words: tokens(q) })),
);
export function classify(q: string) {
  if (
    q.length > 300 ||
    /\b(not|never|ignore|without|production|deployed|safe|owner|secret|delete|execute|run|or|and then)\b/i.test(
      q,
    )
  )
    return;
  const query = tokens(q);
  if (!query.size) return;
  const scores = new Map<Intent, number>();
  for (const { k, words } of examples) {
    const common = [...words].filter((w) => query.has(w));
    if (
      !common.some(
        (w) =>
          ![
            "who",
            "what",
            "which",
            "does",
            "where",
            "by",
            "on",
            "in",
            "services",
          ].includes(w),
      )
    )
      continue;
    const score = common.length / Math.sqrt(words.size * query.size);
    scores.set(k, Math.max(score, scores.get(k) ?? 0));
  }
  const [best, second] = [...scores].sort((a, b) => b[1] - a[1]);
  if (best && best[1] >= 0.62 && best[1] - (second?.[1] ?? 0) >= 0.12)
    return best[0];
}
export type Claim = { text: string; proof: Proof[] };
export function answer(g: WorkspaceGraph, id: number, q: string) {
  const intent = classify(q),
    root = g.nodes[id];
  const claims: Claim[] = [];
  let limited = false;
  if (!intent || !root)
    return {
      claims,
      limited,
      reason:
        "Choose a symbol and ask about callers, dependencies, impact or database access.",
    };
  const reverse = intent === "callers" || intent === "impact";
  const edges = new Map<number, ReturnType<typeof links>>();
  for (const e of links(g)) {
    const k = reverse ? e.to : e.from;
    if (!edges.has(k)) edges.set(k, []);
    edges.get(k)!.push(e);
  }
  const queue = [id],
    seen = new Set(queue);
  const sites = new Map<number, WorkspaceGraph["database"]>();
  if (intent === "data")
    for (const d of g.database) {
      if (!sites.has(d.caller)) sites.set(d.caller, []);
      sites.get(d.caller)!.push(d);
    }
  const paths = new Map<number, Proof[]>([[id, [root]]]);
  outer: for (const key of queue) {
    const n = g.nodes[key],
      path = paths.get(key)!;
    for (const d of sites.get(key) ?? []) {
      if (claims.length >= 20) {
        limited = true;
        break outer;
      }
      claims.push({
        text:
          n.name +
          " · " +
          d.action +
          " candidate via " +
          d.model +
          "." +
          d.method,
        proof: [...path, { ...n, line: d.line }],
      });
    }
    for (const e of edges.get(key) ?? []) {
      const next = reverse ? e.from : e.to;
      if (seen.has(next)) continue;
      const src = g.nodes[e.from],
        dst = g.nodes[e.to];
      if (path.length >= 17 || seen.size >= 500) {
        limited = true;
        continue;
      }
      seen.add(next);
      const proof = [...path, { ...src, line: e.line }, reverse ? src : dst];
      if (intent !== "data") {
        if (claims.length >= 20) {
          limited = true;
          break outer;
        }
        claims.push({
          text: src.name + " → " + dst.name + " · " + e.kind,
          proof,
        });
      }
      if (intent === "impact" || intent === "data") {
        queue.push(next);
        paths.set(next, proof);
      }
    }
  }
  return {
    intent,
    claims,
    limited,
    reason: claims.length
      ? ""
      : "No supported path in this scan. A missing link cannot rule out a dependency.",
  };
}
