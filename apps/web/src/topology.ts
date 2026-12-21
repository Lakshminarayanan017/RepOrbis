export type Review = {
  results: {
    name: string;
    repositoryId?: number;
    status: string;
    sha: string;
    packageName: string;
    language: string;
    dependencies: string[];
    evidence?: {
      version: string;
      entry: string;
      ranges: Record<string, string>;
    };
  }[];
  edges: {
    from: string;
    to: string;
    pkg: string;
    ambiguous: boolean;
    compatibility?: "compatible" | "incompatible" | "unknown";
  }[];
};
export type Point = { x: number; y: number };

// Breadth first search records one shortest candidate chain per reachable repo.
export function paths(start: string, edges: Review["edges"], reverse = false) {
  const found = new Map([[start, [start]]]);
  for (const [name, chain] of found) {
    for (const e of edges) {
      const [a, b] = reverse ? [e.to, e.from] : [e.from, e.to];
      if (a === name && !found.has(b)) found.set(b, [...chain, b]);
    }
  }
  found.delete(start);
  return found;
}

// Components of mutually reachable repositories share a column.
// Rank the acyclic component graph by longest incoming path.
export function layout(data: Review) {
  const names = data.results.map((r) => r.name);
  const reach = new Map(names.map((n) => [n, paths(n, data.edges)]));
  const rank = new Map(names.map((n) => [n, 0]));
  for (let pass = 0; pass < names.length; pass++) {
    for (const a of names)
      for (const b of reach.get(a)!.keys()) {
        if (!reach.get(b)!.has(a))
          rank.set(b, Math.max(rank.get(b)!, rank.get(a)! + 1));
      }
  }
  const columns: string[][] = [];
  const isolated = names.filter(
    (n) => !data.edges.some((e) => e.from === n || e.to === n),
  );
  for (const n of names) {
    if (!isolated.includes(n)) (columns[rank.get(n)!] ??= []).push(n);
  }
  const count = Math.ceil(Math.sqrt(isolated.length));
  const rows = Math.max(1, ...columns.map((c) => c.length));
  const width = Math.max(1, count, columns.length) * 310;
  const height =
    (columns.length ? rows * 160 : 0) +
    (count ? Math.ceil(isolated.length / count) * 160 : 0);
  const pos = new Map<string, Point>();
  columns.forEach((col, i) =>
    col.forEach((n, j) =>
      pos.set(n, {
        x: width / 2 + (i - (columns.length - 1) / 2) * 310,
        y: 80 + (rows - col.length) * 80 + j * 160,
      }),
    ),
  );
  isolated.forEach((n, i) =>
    pos.set(n, {
      x: width / 2 + ((i % count) - (count - 1) / 2) * 310,
      y: (columns.length ? rows * 160 : 0) + 80 + Math.floor(i / count) * 160,
    }),
  );
  return { pos, width, height };
}
