import type { EventEdge } from "./event-index";
import type { WorkspaceGraph } from "./workspace-graph";
import { serviceIndex, status } from "./service-index.ts";

type Step = WorkspaceGraph["edges"][number] &
  Partial<Pick<EventEdge, "subscription" | "channel">>;
export type Destination = {
  id: number;
  line: number;
  label: string;
  kind: "Read" | "Write" | "Gap" | "Code";
  reason?: string;
};

export function flowIndex(g: WorkspaceGraph) {
  const outgoing = new Map<number, Step[]>();
  const stops = new Map<number, Destination[]>();
  function stop(d: Destination) {
    if (!stops.has(d.id)) stops.set(d.id, []);
    stops.get(d.id)!.push(d);
  }
  const blocked = new Set(
    serviceIndex(g)
      .rows.filter((row) => status(row) === "Ambiguous")
      .flatMap((row) => row.routes),
  );
  for (const gap of g.events.gaps) stop({ ...gap, kind: "Gap" });
  for (const group of [g.edges, g.http, g.structural, g.events.links]) {
    for (const e of group) {
      if (group === g.structural && e.kind !== "handler candidate") continue;
      if (blocked.has(e.from)) continue;
      if (e.kind === "HTTP candidate" && blocked.has(e.to)) {
        stop({
          id: e.from,
          line: e.line,
          label: g.nodes[e.to].name,
          kind: "Gap",
          reason: "Ambiguous service",
        });
        continue;
      }
      if (!outgoing.has(e.from)) outgoing.set(e.from, []);
      outgoing.get(e.from)!.push(e);
    }
  }
  for (const n of g.nodes)
    if (n.kind === "route" && !outgoing.has(n.id))
      stop({
        id: n.id,
        line: n.line,
        label: n.name,
        kind: "Gap",
        reason: blocked.has(n.id) ? "Ambiguous service" : "No linked handler",
      });
  for (const r of g.requestGaps)
    stop({
      id: r.caller,
      line: r.line,
      label: r.signature,
      kind: "Gap",
      reason: r.reason,
    });
  for (const d of g.database)
    stop({
      id: d.caller,
      line: d.line,
      label: d.model + "." + d.method,
      kind: d.action === "read" ? "Read" : "Write",
    });

  // A single predecessor per node bounds memory even for cyclic service graphs.
  return function trace(root: number, candidates = true) {
    const previous = new Map<number, Step>();
    const queue = [root],
      destinations: Destination[] = [];
    let limited = false,
      withheld = 0;
    for (let i = 0; i < queue.length; i++) {
      const id = queue[i];
      for (const d of stops.get(id) ?? []) destinations.push(d);
      for (const e of outgoing.get(id) ?? []) {
        if (!candidates && e.kind !== "calls") {
          withheld++;
          continue;
        }
        if (e.to === root || previous.has(e.to)) continue;
        if (queue.length >= 500) {
          limited = true;
          continue;
        }
        previous.set(e.to, e);
        queue.push(e.to);
      }
    }
    for (const id of queue.slice(1)) {
      const n = g.nodes[id];
      destinations.push({ id, line: n.line, label: n.name, kind: "Code" });
    }
    function path(id: number) {
      const steps: Step[] = [];
      while (previous.has(id)) {
        const edge = previous.get(id)!;
        steps.push(edge);
        id = edge.from;
      }
      return steps.reverse();
    }
    return {
      destinations,
      path,
      limited,
      withheld,
      count: queue.length,
      repos: new Set(queue.map((id) => g.nodes[id].repo.name)).size,
    };
  };
}
