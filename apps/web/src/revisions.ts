import {
  loadWorkspace,
  type WorkspaceGraph,
  type Repo,
} from "./workspace-graph.ts";
import type { Review } from "./topology.ts";
import { modelIndex } from "./model-index.ts";
import { serviceIndex, status } from "./service-index.ts";

export async function syncWorkspace(
  current: Review,
  signal: AbortSignal,
  report: (s: string) => void,
) {
  report("Checking public default branches…");
  const response = await fetch("/account/public-analysis", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      urls: current.results.map((r) => "https://github.com/" + r.name),
    }),
    signal,
  });
  if (!response.ok)
    throw Error("Unable to refresh all public revisions. Retry later.");
  const review: Review = await response.json();
  if (
    review.results.length !== current.results.length ||
    review.results.some((r, i) => {
      const old = current.results[i];
      return (
        r.name !== old.name ||
        !r.repositoryId ||
        old.repositoryId !== r.repositoryId ||
        !old.sha ||
        !/^[a-f0-9]{40}$/.test(r.sha) ||
        ![
          "Root manifest read",
          "No root package.json",
          "Root manifest excluded",
        ].includes(r.status)
      );
    })
  )
    throw Error(
      "Public access, repository identity or revision changed unexpectedly. Reanalyze the repository list.",
    );
  const stats = { hits: 0, reused: 0 };
  const graph = await loadWorkspace(review, signal, report, stats);
  signal.throwIfAborted();
  return {
    review,
    graph,
    stats,
    changed: review.results
      .filter((r, i) => r.sha !== current.results[i].sha)
      .map((r) => r.name),
  };
}
export type Proof = { repo: Repo; file: string; line: number };
export type Surface = Proof & {
  key: string;
  kind: string;
  name: string;
  shape: string;
  roots: number[];
  ambiguous?: boolean;
};
export function surfaces(g: WorkspaceGraph) {
  const items = new Map<string, Surface>();
  function add(
    kind: string,
    name: string,
    proof: Proof,
    roots: number[],
    shape = "",
    identity = name,
  ) {
    const key = JSON.stringify([proof.repo.name, kind, identity]);
    const prior = items.get(key);
    if (prior) {
      prior.ambiguous = true;
      return;
    }
    items.set(key, {
      key,
      kind,
      name,
      repo: proof.repo,
      file: proof.file,
      line: proof.line,
      roots,
      shape,
    });
  }
  for (const r of serviceIndex(g).rows) {
    const id = r.name.replace(/\/(?::\w+|\{\w+\})(?=\/|$)/g, "/{}");
    for (const n of r.routes)
      add("HTTP route", r.name, g.nodes[n], [n], "", id);
    for (const { spec, op } of r.declared)
      add(
        "OpenAPI",
        r.name,
        { ...spec, line: op.line },
        r.routes,
        op.operationId,
        id,
      );
  }
  for (const e of g.exportsByRepo ?? []) {
    const target = g.nodes[e.target];
    if (target)
      add(
        "Package export",
        e.path + " · " + (e.key || "default"),
        target,
        [target.id],
        [e.format, e.signature].filter(Boolean).join(" "),
      );
  }
  const models = modelIndex(g);
  for (const m of g.models) {
    const ids = models.inspect(m).sites.map((s) => s.caller);
    for (const f of m.fields)
      add(
        "Prisma field",
        m.name + "." + f.name,
        { ...m, line: f.line },
        ids,
        [f.type, f.arity, f.id ? "id" : "", m.table].filter(Boolean).join(" "),
      );
  }
  for (const group of g.events.groups) {
    for (const [direction, sites] of [
      ["publisher", group.publishers],
      ["subscriber", group.subscriptions],
    ] as const) {
      const byRepo = new Map<string, typeof sites>();
      for (const site of sites) {
        const k = g.nodes[site.caller].repo.name;
        if (!byRepo.has(k)) byRepo.set(k, []);
        byRepo.get(k)!.push(site);
      }
      for (const list of byRepo.values()) {
        const n = g.nodes[list[0].caller];
        const peers =
          direction === "publisher" ? group.subscriptions : group.publishers;
        add(
          group.broker + " " + direction,
          group.channel,
          { ...n, line: list[0].line },
          peers.map((p) => p.target ?? p.caller),
        );
      }
    }
  }
  return items;
}
export function compare(before: WorkspaceGraph, after: WorkspaceGraph) {
  const next = surfaces(after),
    changes = [];
  for (const item of surfaces(before).values()) {
    const now = next.get(item.key);
    if (!now || item.shape !== now.shape || now.ambiguous !== item.ambiguous)
      changes.push({
        item,
        now,
        reason:
          item.ambiguous || now?.ambiguous
            ? "Ambiguous"
            : !now
              ? "Missing from scan"
              : "Definition changed",
      });
  }
  return changes;
}
export function links(g: WorkspaceGraph) {
  const blocked = new Set(
    serviceIndex(g)
      .rows.filter((r) => status(r) === "Ambiguous")
      .flatMap((r) => r.routes),
  );
  return [
    ...g.edges,
    ...g.http,
    ...g.structural.filter((e) => e.kind === "handler candidate"),
    ...g.events.links,
  ].filter((e) => !blocked.has(e.from) && !blocked.has(e.to));
}
export function affected(g: WorkspaceGraph, item: Surface) {
  const incoming = new Map<number, ReturnType<typeof links>>();
  for (const e of links(g)) {
    if (!incoming.has(e.to)) incoming.set(e.to, []);
    incoming.get(e.to)!.push(e);
  }
  const rows = new Map<
    number,
    { id: number; depth: number; line: number; via?: number }
  >();
  let limited = false;
  for (const id of item.ambiguous ? [] : item.roots) {
    if (rows.size >= 500) {
      limited = true;
      break;
    }
    rows.set(id, { id, depth: 0, line: g.nodes[id].line });
  }
  for (const { id, depth } of rows.values()) {
    for (const e of incoming.get(id) ?? []) {
      if (rows.has(e.from)) continue;
      if (rows.size >= 500) {
        limited = true;
        break;
      }
      rows.set(e.from, { id: e.from, depth: depth + 1, line: e.line, via: id });
    }
  }
  const results = [...rows.values()].filter(
    (r) =>
      r.depth ||
      !["HTTP route", "OpenAPI", "Package export"].includes(item.kind),
  );
  return { results, limited };
}
export function url(p: Proof) {
  return (
    "https://github.com/" +
    p.repo.name +
    "/blob/" +
    p.repo.sha +
    "/" +
    p.file.split("/").map(encodeURIComponent).join("/") +
    "#L" +
    p.line
  );
}
