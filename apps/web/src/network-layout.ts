import type { WorkspaceGraph } from "./workspace-graph";

// Repository centers are stable across filters. File members begin around
// their file, then local springs pull collaborating symbols into groups.
export function networkLayout(g: WorkspaceGraph) {
  const edges = [...g.structural, ...g.edges, ...g.http];
  const degree = new Uint32Array(g.nodes.length);
  for (const e of edges) {
    degree[e.from]++;
    degree[e.to]++;
  }
  const groups = new Map<string, number[]>();
  for (const n of g.nodes) {
    if (!groups.has(n.repo.name)) groups.set(n.repo.name, []);
    groups.get(n.repo.name)!.push(n.id);
  }
  const cols = Math.ceil(Math.sqrt(groups.size * 1.34));
  const columns = groups.size === 4 ? 2 : Math.min(cols, groups.size);
  const rows = Math.ceil(groups.size / columns);
  const points = g.nodes.map(() => ({ x: 0, y: 0 }));
  const regions = Array.from(groups, ([name, ids], index) => {
    const row = Math.floor(index / columns);
    const cx =
      500 +
      ((index % columns) -
        (Math.min(columns, groups.size - row * columns) - 1) / 2) *
        (940 / columns);
    const cy = 335 + (row - (rows - 1) / 2) * (605 / rows);
    const w = 426 / columns,
      h = 236 / rows;
    const members = new Map<string, number[]>();
    for (const id of ids) {
      const file = g.nodes[id].file;
      if (!members.has(file)) members.set(file, []);
      members.get(file)!.push(id);
    }
    let f = 0;
    for (const list of members.values()) {
      const t = f * 2.4 + index;
      const r =
        members.size === 1 ? 0 : 0.79 * Math.sqrt((f + 0.35) / members.size);
      f++;
      const size =
        members.size === 1
          ? 0.91
          : Math.min(0.5, Math.sqrt(list.length / ids.length) * 0.78);
      list.forEach((id, i) => {
        const radius = size * Math.sqrt(i / list.length),
          angle = i * 2.4 + t;
        points[id] = {
          x: cx + w * (r * Math.cos(t) + radius * Math.cos(angle)),
          y: cy + h * (r * Math.sin(t) + radius * Math.sin(angle)),
        };
      });
    }
    return { name, ids, cx, cy, w, h };
  });
  if (g.nodes.length <= 1800) {
    const dx = new Float64Array(points.length),
      dy = new Float64Array(points.length);
    for (let pass = 0; pass < 48; pass++) {
      dx.fill(0);
      dy.fill(0);
      for (const e of edges) {
        const a = points[e.from],
          b = points[e.to];
        const same = g.nodes[e.from].repo === g.nodes[e.to].repo;
        const k = same ? (e.kind === "defines" ? 0.009 : 0.045) : 0.003;
        const x = (b.x - a.x) * k,
          y = (b.y - a.y) * k;
        dx[e.from] += x;
        dy[e.from] += y;
        dx[e.to] -= x;
        dy[e.to] -= y;
      }
      for (const { ids, cx, cy, w, h } of regions) {
        const gap = Math.min(62, Math.sqrt((w * h) / ids.length) * 1.54);
        const cells = new Map<number, number[]>();
        for (const id of ids) {
          const a = points[id],
            cell = Math.floor(a.x / gap) + 2048 * Math.floor(a.y / gap);
          for (let j = -1; j <= 1; j++)
            for (let k = -1; k <= 1; k++) {
              const bucket = cells.get(cell + j * 2048 + k);
              if (!bucket) continue;
              for (const other of bucket) {
                const b = points[other],
                  x = a.x - b.x,
                  y = a.y - b.y,
                  d = Math.sqrt(x * x + y * y) || 1;
                if (d >= gap) continue;
                const force = (0.24 * (gap - d)) / d;
                dx[id] += x * force;
                dy[id] += y * force;
                dx[other] -= x * force;
                dy[other] -= y * force;
              }
            }
          if (!cells.has(cell)) cells.set(cell, []);
          cells.get(cell)!.push(id);
        }
        for (const id of ids) {
          const p = points[id];
          const u = (p.x + dx[id] - cx) / w,
            v = (p.y + dy[id] - cy) / h;
          const scale = 1.035 / (1 + 0.15 * Math.pow(u * u + v * v, 2));
          p.x = cx + w * u * scale;
          p.y = cy + h * v * scale;
        }
      }
    }
  }
  const priority = g.nodes
    .map((n) => n.id)
    .sort((a, b) => degree[b] - degree[a] || a - b);
  return { points, degree, edges, regions, priority };
}
