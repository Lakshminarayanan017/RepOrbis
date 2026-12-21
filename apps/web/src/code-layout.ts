import type { CodeMap } from "../../api/discovery";
export type Region = {
  name: string;
  files: number[];
  x: number;
  y: number;
  w: number;
  h: number;
};

// Use the first varying path component, so a common src/ wrapper doesn't
// collapse a whole repository into one group. Root files stay separate.
function partition(files: CodeMap["nodes"], order: number[]) {
  const index = new Map(files.map((file, i) => [file.id, i]));
  const paths = files.map((f) => f.file.split("/").slice(0, -1));
  let depth = 0;
  while (
    paths.length &&
    paths.every((p) => p[depth] && p[depth] === paths[0][depth])
  )
    depth++;
  const folders = new Map<string, number[]>();
  for (const i of order) {
    const name = paths[index.get(i)!].slice(0, depth + 1).join("/") + "/";
    if (!folders.has(name)) folders.set(name, []);
    folders.get(name)!.push(i);
  }
  const groups = [...folders]
    .map(([name, files]) => ({ name, files, weight: 4 + files.length }))
    .sort((a, b) => b.weight - a.weight);
  const regions: Region[] = [];
  function split(
    items: typeof groups,
    x: number,
    y: number,
    w: number,
    h: number,
  ) {
    if (!items.length) return;
    if (items.length === 1) {
      regions.push({ name: items[0].name, files: items[0].files, x, y, w, h });
      return;
    }
    const total = items.reduce((sum, g) => sum + g.weight, 0);
    let left = items[0].weight,
      i = 1;
    while (i < items.length - 1 && 2 * left + items[i].weight <= total)
      left += items[i++].weight;
    const r = left / total;
    if (w >= h) {
      split(items.slice(0, i), x, y, w * r, h);
      split(items.slice(i), x + w * r, y, w * (1 - r), h);
    } else {
      split(items.slice(0, i), x, y, w, h * r);
      split(items.slice(i), x, y + h * r, w, h * (1 - r));
    }
  }
  split(groups, -480, -320, 960, 610);
  return regions;
}

export function positions(map: CodeMap, folders = false) {
  const files = map.nodes.filter((n) => n.kind === "file");
  const byPath = new Map(files.map((f) => [f.file, f.id]));
  // Language passes append their own files after earlier declarations.
  const groups: number[][] = [];
  const neighbors: Set<number>[] = [];
  for (const file of files) {
    groups[file.id] = [];
    neighbors[file.id] = new Set();
  }
  for (const n of map.nodes)
    if (n.kind !== "file") groups[byPath.get(n.file)!].push(n.id);
  for (const e of map.edges) {
    const a = byPath.get(map.nodes[e.from].file)!,
      b = byPath.get(map.nodes[e.to].file)!;
    if (a !== b) {
      neighbors[a].add(b);
      neighbors[b].add(a);
    }
  }
  const order = files
    .map((f) => f.id)
    .sort(
      (a, b) =>
        neighbors[b].size - neighbors[a].size ||
        groups[b].length - groups[a].length,
    );
  const regions = partition(files, order);
  const points = map.nodes.map(() => ({ x: 0, y: 0 }));
  if (folders) {
    for (const box of regions) {
      const count = box.files.length;
      const header = Math.min(38, box.h * 0.28);
      const columns = Math.min(
        count,
        Math.max(1, Math.round(Math.sqrt((count * box.w) / (box.h - header)))),
      );
      const rows = Math.ceil(count / columns);
      const dx = box.w / columns,
        dy = (box.h - header) / rows;
      box.files.forEach((file, i) => {
        const row = Math.floor(i / columns);
        const cols = Math.min(columns, count - row * columns);
        const x = box.x + box.w / 2 + ((i % columns) - (cols - 1) / 2) * dx;
        const y = box.y + header + (row + 0.5) * dy;
        points[file] = { x, y };
        const children = groups[file];
        children.forEach((id, j) => {
          const a = j * 2.4 + file;
          const r =
            Math.min(dx, dy) *
            (0.13 + 0.31 * Math.sqrt((j + 1) / children.length));
          points[id] = { x: x + r * Math.cos(a), y: y + r * Math.sin(a) };
        });
      });
    }
    return { points, order, regions };
  }
  const centers = order.map((id, i) => ({
    id,
    x: Math.cos(i * 2.4) * 90 * Math.sqrt(i),
    y: Math.sin(i * 2.4) * 90 * Math.sqrt(i),
    radius: 34 + 11 * Math.sqrt(groups[id].length),
  }));
  // Pack each file's declarations together. Pull connected file groups closer.
  for (let pass = 0; pass < 100; pass++)
    for (const [i, a] of centers.entries()) {
      a.x *= 0.994;
      a.y *= 0.994;
      for (let j = 0; j < i; j++) {
        const b = centers[j],
          dx = a.x - b.x,
          dy = a.y - b.y,
          d = Math.hypot(dx, dy) || 1;
        const gap = a.radius + b.radius - d;
        const step =
          (gap * (gap > 0 ? 0.46 : neighbors[a.id].has(b.id) ? 0.013 : 0)) / d;
        a.x += dx * step;
        a.y += dy * step;
        b.x -= dx * step;
        b.y -= dy * step;
      }
    }
  for (const c of centers) {
    points[c.id] = { x: c.x, y: c.y };
    groups[c.id].forEach((id, i) => {
      const angle = i * 2.4 + c.id,
        r = 18 + 11 * Math.sqrt(i);
      points[id] = {
        x: c.x + r * Math.cos(angle),
        y: c.y + r * Math.sin(angle),
      };
    });
  }
  const width = Math.max(
    0.45,
    ...centers.map((c) => (Math.abs(c.x) + c.radius) / 450),
  );
  const height = Math.max(
    0.45,
    ...centers.map((c) => (Math.abs(c.y) + c.radius) / 300),
  );
  const extent = Math.max(width, height);
  return {
    points: points.map((p) => ({
      x: p.x / Math.max(width, extent * 0.65),
      y: p.y / Math.max(height, extent * 0.65),
    })),
    order,
    regions,
  };
}
