import { useEffect, useMemo, useRef, useState } from "react";
import { networkLayout } from "./network-layout";
import type { WorkspaceGraph } from "./workspace-graph";
import sample from "./shop-example.json";
import "./network.css";
const colors: Record<string, string> = {
  file: "#b394ff",
  function: "#54e4e0",
  callback: "#d281ff",
  method: "#ff88cc",
  class: "#ffcb7b",
  type: "#759dff",
  route: "#8aea95",
};
const initial = { x: 0, y: 0, k: 1 };
export function Network({
  graph: g,
  example,
}: {
  graph: WorkspaceGraph;
  example: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const layout = useMemo(() => networkLayout(g), [g]);
  const [filter, layer] = useState("All connections");
  const [query, search] = useState("");
  const [id, pick] = useState(g.http[0]?.to ?? g.targets[0] ?? 0);
  const [camera, setCamera] = useState(initial);
  const [size, resize] = useState({ w: 1000, h: 650 });
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(
    null,
  );
  const { points, degree, regions, priority } = layout;
  const edges = useMemo(
    () =>
      layout.edges.filter(
        (e) =>
          filter === "All connections" ||
          (filter === "HTTP candidates" && e.kind === "HTTP candidate") ||
          (filter === "Between repositories" &&
            g.nodes[e.from].repo !== g.nodes[e.to].repo) ||
          (filter === "Function calls" &&
            (e.kind === "calls" || e.kind === "call candidate")),
      ),
    [layout, filter, g],
  );
  const visible = useMemo(
    () =>
      filter === "All connections"
        ? new Set(priority)
        : new Set(edges.flatMap((e) => [e.from, e.to])),
    [priority, edges, filter],
  );
  const links = useMemo(
    () =>
      edges
        .filter((e) => e.from === id || e.to === id)
        .sort(
          (a, b) =>
            Number(b.kind === "HTTP candidate") -
            Number(a.kind === "HTTP candidate"),
        ),
    [edges, id],
  );
  const selected = g.nodes[id];
  const results = useMemo(
    () =>
      priority.filter((i) => {
        const n = g.nodes[i];
        return (
          visible.has(i) &&
          (n.repo.name + " " + n.name + " " + n.file)
            .toLowerCase()
            .includes(query.toLowerCase())
        );
      }),
    [query, g, visible, priority],
  );
  const { w, h } = size;
  const base = Math.min(w / 1000, h / 650),
    s = base * camera.k;
  const screen = (i: number) => ({
    x: (points[i].x - 500) * s + w / 2 + camera.x,
    y: (points[i].y - 325) * s + h / 2 + camera.y,
  });
  function zoom(by: number, x = 0, y = 0) {
    setCamera((c) => {
      const k = Math.max(0.5, Math.min(32, c.k * by));
      return { k, x: x + ((c.x - x) * k) / c.k, y: y + ((c.y - y) * k) / c.k };
    });
  }
  function select(i: number, center = false) {
    pick(i);
    search("");
    if (center) {
      const k = Math.max(1.6, camera.k);
      setCamera({
        k,
        x: (500 - points[i].x) * base * k,
        y: (325 - points[i].y) * base * k,
      });
    }
  }
  useEffect(() => {
    const el = canvas.current!;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) resize({ w: width, h: height });
    });
    observer.observe(el);
    function wheel(e: WheelEvent) {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoom(
        e.deltaY < 0 ? 1.2 : 1 / 1.2,
        e.clientX - rect.left - rect.width / 2,
        e.clientY - rect.top - rect.height / 2,
      );
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      observer.disconnect();
      el.removeEventListener("wheel", wheel);
    };
  }, []);
  useEffect(() => {
    const el = canvas.current!,
      ctx = el.getContext("2d")!;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    if (el.width !== Math.round(w * ratio)) el.width = Math.round(w * ratio);
    if (el.height !== Math.round(h * ratio)) el.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const pos = points.map((_, i) => screen(i));
    const neighbors = new Set(links.flatMap((e) => [e.from, e.to]));
    const crowded = visible.size > 3000 && camera.k < 3;
    const boxes: { x: number; y: number; w: number }[] = [];
    ctx.font = "bold 13px Consolas, monospace";
    for (const r of regions) {
      const x = (r.cx - 500) * s + w / 2 + camera.x,
        y = (r.cy - 325) * s + h / 2 + camera.y;
      const halo = ctx.createRadialGradient(x, y, 0, x, y, r.w * s);
      halo.addColorStop(0, "#7136b82d");
      halo.addColorStop(1, "#4b197900");
      ctx.fillStyle = halo;
      ctx.fillRect(x - r.w * s, y - r.w * s, r.w * s * 2, r.w * s * 2);
    }
    function drawEdge(e: (typeof edges)[number], hot: boolean) {
      const a = pos[e.from],
        b = pos[e.to];
      if (!a || !b) return;
      const margin = 0.15 * Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
      if (
        Math.max(a.x, b.x) < -margin ||
        Math.max(a.y, b.y) < -margin ||
        Math.min(a.x, b.x) > w + margin ||
        Math.min(a.y, b.y) > h + margin
      )
        return;
      const between = g.nodes[e.from].repo !== g.nodes[e.to].repo;
      const api = e.kind === "HTTP candidate";
      const color = api
        ? "#ff90cb"
        : between
          ? "#ffbe66"
          : e.kind === "defines"
            ? "#9472ec"
            : e.kind === "calls"
              ? "#40dbe1"
              : "#a68aff";
      const dx = b.x - a.x,
        dy = b.y - a.y;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(
        (a.x + b.x) / 2 + dy * 0.14,
        (a.y + b.y) / 2 - dx * 0.14,
        b.x,
        b.y,
      );
      ctx.strokeStyle = color;
      ctx.lineWidth = hot ? 2.4 : between ? 1.3 : 0.85;
      ctx.globalAlpha = hot
        ? 1
        : crowded
          ? 0.08
          : between
            ? 0.53
            : e.kind === "defines"
              ? 0.18
              : 0.45;
      ctx.setLineDash(e.kind.endsWith("candidate") ? [4, 3] : []);
      ctx.stroke();
    }
    const stride = Math.max(1, Math.ceil(edges.length / 14000));
    for (let i = 0; i < edges.length; i += stride) drawEdge(edges[i], false);
    links.forEach((e) => drawEdge(e, true));
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    for (const i of visible) {
      const { x, y } = pos[i];
      if (x < -12 || x > w + 12 || y < -12 || y > h + 12) continue;
      const node = g.nodes[i],
        color = colors[node.kind] ?? "#ae90ff";
      const r =
        (crowded ? 1.25 : Math.min(8, 2.4 + Math.sqrt(degree[i]))) *
        Math.min(1.75, Math.sqrt(camera.k));
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      if (i === id || neighbors.has(i)) {
        ctx.beginPath();
        ctx.arc(x, y, r + 3, 0, Math.PI * 2);
        ctx.strokeStyle = i === id ? "white" : color;
        ctx.lineWidth = i === id ? 2 : 1;
        ctx.stroke();
      }
    }
    ctx.textAlign = "center";
    function title(
      text: string,
      x: number,
      y: number,
      color: string,
      important = false,
    ) {
      const width = ctx.measureText(text).width / 2 + 5;
      if (
        x < width ||
        x > w - width ||
        y < 15 ||
        y > h - 6 ||
        (!important &&
          boxes.some(
            (b) => Math.abs(b.x - x) < b.w + width && Math.abs(b.y - y) < 19,
          ))
      )
        return;
      boxes.push({ x, y, w: width });
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#0b0717";
      ctx.strokeText(text, x, y);
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
    }
    for (const r of regions)
      title(
        r.name.toUpperCase(),
        (r.cx - 500) * s + w / 2 + camera.x,
        (r.cy - r.h - 325) * s + h / 2 + camera.y,
        "#d2b7ff",
      );
    ctx.font = "12px 'Space Grotesk',sans-serif";
    for (const i of [id, ...neighbors, ...priority]) {
      if (boxes.length > Math.min(60, 17 * camera.k)) break;
      if (!visible.has(i) || !pos[i]) continue;
      title(
        g.nodes[i].name.slice(0, 28),
        pos[i].x,
        pos[i].y - 12,
        i === id ? "white" : "#e0dcf4",
      );
    }
  }, [layout, edges, visible, links, id, camera, size]);
  function proof(i: number, line: number) {
    const n = g.nodes[i],
      r = n.repo;
    if (example)
      return (
        <code className="networkCode">
          {
            (sample.sources as Record<string, string>)[r.packageName]?.split(
              "\n",
            )[line - 1]
          }
        </code>
      );
    return (
      <a
        href={
          "https://github.com/" +
          r.name +
          "/blob/" +
          r.sha +
          "/" +
          n.file.split("/").map(encodeURIComponent).join("/") +
          "#L" +
          line
        }
        target="_blank"
        rel="noreferrer"
      >
        {n.file}:{line} ↗
      </a>
    );
  }
  return (
    <div className="atlasBody sourceBody network">
      <div className="atlasMain">
        <div className="atlasTools">
          <input
            type="search"
            aria-label="Search network"
            placeholder="Search symbols, files or repositories"
            value={query}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && results.length) select(results[0], true);
            }}
          />
          <select
            aria-label="Network connections"
            value={filter}
            onChange={(e) => {
              const value = e.target.value;
              layer(value);
              setCamera(initial);
              search("");
              const first = layout.edges.find((l) =>
                value === "HTTP candidates"
                  ? l.kind === "HTTP candidate"
                  : value === "Between repositories"
                    ? g.nodes[l.from].repo !== g.nodes[l.to].repo
                    : value === "Function calls"
                      ? l.kind === "calls" || l.kind === "call candidate"
                      : true,
              );
              if (first) pick(first.to);
            }}
          >
            {[
              "All connections",
              "Between repositories",
              "HTTP candidates",
              "Function calls",
            ].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
        <div className="netPlane">
          {query && (
            <div className="codeResults">
              {results.length} matches
              {results.slice(0, 40).map((i) => (
                <button
                  className="chain"
                  key={i}
                  onClick={() => select(i, true)}
                >
                  {g.nodes[i].name} · {g.nodes[i].repo.name} · {g.nodes[i].file}
                  :{g.nodes[i].line}
                </button>
              ))}
            </div>
          )}
          <canvas
            aria-label="Workspace network"
            ref={canvas}
            onPointerDown={(e) => {
              drag.current = {
                x: e.clientX,
                y: e.clientY,
                ox: camera.x,
                oy: camera.y,
              };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (d)
                setCamera({
                  ...camera,
                  x: d.ox + e.clientX - d.x,
                  y: d.oy + e.clientY - d.y,
                });
            }}
            onPointerCancel={() => (drag.current = null)}
            onPointerUp={(e) => {
              const d = drag.current;
              drag.current = null;
              if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5)
                return;
              const b = e.currentTarget.getBoundingClientRect();
              let closest = 13,
                hit;
              for (const i of visible) {
                const p = screen(i),
                  dist = Math.hypot(
                    e.clientX - b.left - p.x,
                    e.clientY - b.top - p.y,
                  );
                if (dist < closest) {
                  closest = dist;
                  hit = i;
                }
              }
              if (hit !== undefined) select(hit);
            }}
          />
          <div className="mapControls">
            <button aria-label="Zoom out network" onClick={() => zoom(0.8)}>
              −
            </button>
            <button onClick={() => setCamera(initial)}>Fit network</button>
            <button aria-label="Zoom in network" onClick={() => zoom(1.25)}>
              +
            </button>
            <small>{Math.round(camera.k * 100)}%</small>
          </div>
        </div>
        <div className="atlasKey">
          <span style={{ color: colors.file }}>● Files</span>
          <span style={{ color: colors.function }}>● Functions</span>
          <span style={{ color: colors.route }}>● Routes</span>
          <span style={{ color: "#ff90cb" }}>┄ HTTP</span>
          <span>┄ Package calls</span>
        </div>
      </div>
      <aside aria-label="Network evidence">
        <small>{regions.length} REPOSITORIES</small>
        <h2>
          {visible.size} nodes · {edges.length} links
        </h2>
        <p>
          {g.http.length} HTTP candidates · {g.ambiguousRequests} ambiguous ·{" "}
          {g.unmatchedRequests} unmatched
        </p>
        <p className="wsWarning">
          HTTP matches use method and path only. Hosts and deployment are
          unverified.
        </p>
        {edges.length > 14000 && (
          <p>Background edges sampled. Select a node to draw all its links.</p>
        )}
        {selected && visible.has(id) ? (
          <>
            <small>
              {selected.repo.name} · {selected.kind}
            </small>
            <h3>{selected.name}</h3>
            {proof(id, selected.line)}
            <h3>Connections · {links.length}</h3>
            {links.slice(0, 50).map((e, k) => {
              const other = e.from === id ? e.to : e.from,
                n = g.nodes[other];
              return (
                <div className="evidenceCard" key={k}>
                  <small>{e.kind.toUpperCase()}</small>
                  <button className="chain" onClick={() => select(other, true)}>
                    {e.from === id ? "→ " : "← "}
                    {n.repo.name} / {n.name}
                  </button>
                  {proof(e.from, e.line)}
                </div>
              );
            })}
            {links.length > 50 && <p>First 50 connections shown.</p>}
          </>
        ) : (
          <p>No nodes in this filter.</p>
        )}
      </aside>
    </div>
  );
}
