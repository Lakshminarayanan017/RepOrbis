import { useEffect, useMemo, useRef, useState } from "react";
import { layout, paths, type Review, type Point } from "./topology";
import "./graph.css";
import { Files } from "./files";
import { SourceGraph } from "./code-map";
import { Workspace } from "./workspace";

function curve(a: Point, b: Point, back: boolean) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length < 1) return "";
  const offset = back ? 95 : length > 470 ? -92 : 0;
  const mid = {
    x: (a.x + b.x) / 2 - (offset * dy) / length,
    y: (a.y + b.y) / 2 + (offset * dx) / length,
  };
  function port(c: Point) {
    const x = mid.x - c.x,
      y = mid.y - c.y;
    const scale = Math.min(110 / Math.abs(x), 43 / Math.abs(y));
    return [c.x + x * scale, c.y + y * scale].join(" ");
  }
  return "M " + port(a) + " Q " + mid.x + " " + mid.y + " " + port(b);
}
const short = (s: string, n = 21) =>
  s.length > n ? s.slice(0, n - 1) + "…" : s;
const zero = { x: 0, y: 0 };
export function RepoGraph({
  data,
  update,
  close,
}: {
  data: Review;
  update: (next: Review) => void;
  close: () => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [trail, history] = useState<string[]>([]);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{
    start: Point;
    origin: Point;
    id?: string;
    pointer: number;
  } | null>(null);
  const [selected, pick] = useState(
    data.edges[0]?.from ?? data.results[0].name,
  );
  const [filter, search] = useState(""),
    [view, mode] = useState("Map"),
    [focus, limit] = useState(false);
  const [zoom, scale] = useState(1),
    [pan, move] = useState(zero);
  const [coords, place] = useState(new Map<string, Point>());
  const [size, resize] = useState({ w: 900, h: 560 });
  useEffect(() => {
    const d = modal.current!;
    d.showModal();
    const ro = new ResizeObserver(([e]) => {
      if (e.contentRect.width)
        resize({ w: e.contentRect.width, h: e.contentRect.height });
    });
    ro.observe(svg.current!);
    return () => {
      ro.disconnect();
      d.close();
    };
  }, []);
  const repo = data.results.find((n) => n.name === selected)!;
  const upstream = paths(selected, data.edges, true),
    downstream = paths(selected, data.edges);
  const connected = (name: string) =>
    selected === name || upstream.has(name) || downstream.has(name);
  const graph = useMemo(() => layout(data), [data]);
  const point = (n: string) => coords.get(n) ?? graph.pos.get(n)!;
  const factor =
    Math.min(size.w / graph.width, size.h / graph.height, 1.32) * zoom;
  const cx = size.w / 2 - (graph.width * factor) / 2 + pan.x,
    cy = size.h / 2 - (graph.height * factor) / 2 + pan.y;
  function reset() {
    scale(1);
    move(zero);
    place(new Map());
  }
  function magnify(x: number) {
    const next = Math.min(6, Math.max(0.35, zoom * x));
    move({ x: (pan.x * next) / zoom, y: (pan.y * next) / zoom });
    scale(next);
  }
  function select(n: string, center = false) {
    pick(n);
    if (center) {
      const { x, y } = point(n);
      move({
        x: (graph.width / 2 - x) * factor,
        y: (graph.height / 2 - y) * factor,
      });
    }
  }
  const matches = (n: string) => n.toLowerCase().includes(filter.toLowerCase());
  const links = data.edges.filter(
    (e) => e.from === selected || e.to === selected,
  );
  const manifest = (name: string) => {
    const n = data.results.find((r) => r.name === name)!;
    return (
      <a
        href={"https://github.com/" + name + "/blob/" + n.sha + "/package.json"}
        target="_blank"
        rel="noreferrer"
      >
        {name} · {n.sha.slice(0, 8)} ↗
      </a>
    );
  };
  const total = data.results.filter(
    (n) => n.status === "Root manifest read",
  ).length;
  return (
    <dialog
      className="atlas"
      ref={modal}
      onCancel={close}
      aria-label="Repository graph"
    >
      <div className="atlasTop">
        <div>
          <small>REPORBIS &nbsp; / &nbsp; PUBLIC GITHUB</small>
          <h2>Repository graph</h2>
        </div>
        <div className="tabs">
          {["Map", "List", "Files", "Code graph", "Workspace"].map((v) => (
            <button
              key={v}
              aria-pressed={view === v}
              onClick={() => {
                if (v !== "Code graph") history([]);
                mode(v);
              }}
            >
              {v}
            </button>
          ))}
        </div>
        <button onClick={close}>Close ×</button>
      </div>
      {view === "Workspace" && <Workspace review={data} update={update} />}
      {view === "Files" && (
        <Files key={repo.name} name={repo.name} sha={repo.sha} />
      )}
      {view === "Code graph" && (
        <SourceGraph
          key={repo.name}
          name={repo.name}
          sha={repo.sha}
          review={data}
          navigate={(target) => {
            history([...trail, repo.name].slice(-12));
            pick(target);
          }}
          back={
            trail.length
              ? {
                  name: trail[trail.length - 1],
                  go: () => {
                    pick(trail[trail.length - 1]);
                    history(trail.slice(0, -1));
                  },
                }
              : undefined
          }
        />
      )}
      <div
        className={
          view === "Files" || view === "Code graph" || view === "Workspace"
            ? "atlasBody isFiles"
            : "atlasBody"
        }
      >
        <div className="atlasMain">
          <div className="atlasTools">
            <input
              type="search"
              aria-label="Find repository"
              placeholder="Find a repository"
              value={filter}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  const r = data.results.find((n) => matches(n.name));
                  if (r) select(r.name, true);
                }
              }}
            />
            <button aria-pressed={focus} onClick={() => limit(!focus)}>
              Connected only
            </button>
          </div>
          <div className="plane" hidden={view !== "Map"}>
            <svg
              ref={svg}
              role="group"
              aria-label="Repository dependency map"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "+" || e.key === "=") magnify(1.25);
                if (e.key === "-") magnify(0.8);
                if (e.key === "Home") reset();
                if (e.key.startsWith("Arrow")) {
                  e.preventDefault();
                  move({
                    x:
                      pan.x +
                      (e.key === "ArrowRight"
                        ? -40
                        : e.key === "ArrowLeft"
                          ? 40
                          : 0),
                    y:
                      pan.y +
                      (e.key === "ArrowDown"
                        ? -40
                        : e.key === "ArrowUp"
                          ? 40
                          : 0),
                  });
                }
              }}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                const id =
                  (e.target as Element)
                    .closest("[data-repo]")
                    ?.getAttribute("data-repo") ?? undefined;
                if (id) select(id);
                drag.current = {
                  pointer: e.pointerId,
                  id,
                  start: { x: e.clientX, y: e.clientY },
                  origin: id ? point(id) : pan,
                };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onLostPointerCapture={() => (drag.current = null)}
              onPointerMove={(e) => {
                const d = drag.current;
                if (!d || d.pointer !== e.pointerId) return;
                const div = d.id ? factor : 1;
                const p = {
                  x: d.origin.x + (e.clientX - d.start.x) / div,
                  y: d.origin.y + (e.clientY - d.start.y) / div,
                };
                if (d.id) place(new Map(coords).set(d.id, p));
                else move(p);
              }}
            >
              <defs>
                {["violet", "amber"].map((c) => (
                  <marker
                    id={c}
                    key={c}
                    markerWidth="9"
                    markerHeight="9"
                    refX="8"
                    refY="4"
                    orient="auto"
                  >
                    <path
                      d="M0 0L8 4L0 8Z"
                      fill={c === "amber" ? "#ffbf68" : "#bb91ff"}
                    />
                  </marker>
                ))}
              </defs>
              <g
                transform={
                  "translate(" + cx + " " + cy + ") scale(" + factor + ")"
                }
              >
                {data.edges.map((e) => {
                  if (focus && (!connected(e.from) || !connected(e.to)))
                    return null;
                  const path = curve(
                    point(e.from),
                    point(e.to),
                    data.edges.some((f) => e.to === f.from && e.from === f.to),
                  );
                  const hot = e.from === selected || e.to === selected;
                  return (
                    <path
                      key={e.from + ":" + e.to}
                      d={path}
                      fill="none"
                      opacity={hot ? 1 : 0.45}
                      stroke={e.ambiguous ? "#ffbf68" : "#bb91ff"}
                      strokeWidth={hot ? 2.5 : 1.6}
                      strokeDasharray={e.ambiguous ? "6 5" : undefined}
                      markerEnd={e.ambiguous ? "url(#amber)" : "url(#violet)"}
                    >
                      <title>
                        {e.from} declares {e.pkg} · {e.to}
                      </title>
                    </path>
                  );
                })}
                {data.results.map((n) => {
                  if (focus && !connected(n.name)) return null;
                  const p = point(n.name),
                    [owner, title] = n.name.split("/");
                  const selectedNode = n.name === selected;
                  return (
                    <g
                      key={n.name}
                      role="button"
                      tabIndex={0}
                      aria-pressed={selectedNode}
                      aria-label={n.name}
                      data-repo={n.name}
                      opacity={matches(n.name) ? 1 : 0.28}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          select(n.name);
                        }
                      }}
                      onClick={() => select(n.name)}
                      transform={"translate(" + p.x + " " + p.y + ")"}
                    >
                      <title>
                        {n.name} · {n.status}
                      </title>
                      <rect x="-108" y="-41" width="216" height="82" rx="13" />
                      <path
                        d="M-89 -15h14v16h-14z M-89 -3h14 M-85 1v5l3 -2 3 2v-5"
                        fill="none"
                        stroke="#c59bff"
                        strokeWidth="2"
                      />
                      <text x="-60" y="-17" fontSize="12" fill="#c8b4e6">
                        {short(owner)}
                      </text>
                      <text
                        x="-60"
                        y="5"
                        fontSize="16"
                        fontWeight="600"
                        fill="white"
                      >
                        {short(title, 16)}
                      </text>
                      <text
                        x="-60"
                        y="25"
                        fontSize="11"
                        fill={
                          n.status === "Root manifest read"
                            ? "#e1cdff"
                            : "#ffd295"
                        }
                      >
                        {n.status === "Root manifest read"
                          ? short(n.language, 12) +
                            " · " +
                            n.dependencies.length +
                            " deps"
                          : n.sha &&
                              ["Python", "Java", "Go", "C#"].includes(
                                n.language,
                              )
                            ? n.language + " · no npm manifest"
                            : "Manifest unavailable"}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>
            <div className="mapControls">
              <button aria-label="Zoom out" onClick={() => magnify(0.8)}>
                −
              </button>
              <button onClick={reset}>Fit</button>
              <button aria-label="Zoom in" onClick={() => magnify(1.25)}>
                +
              </button>
            </div>
          </div>
          {view === "List" && (
            <div className="repoList">
              {data.results
                .filter((n) => matches(n.name) && (!focus || connected(n.name)))
                .map((n) => (
                  <button
                    key={n.name}
                    aria-pressed={n.name === selected}
                    onClick={() => select(n.name)}
                  >
                    {n.name}
                    <small>
                      {n.status} · {n.language}
                    </small>
                  </button>
                ))}
            </div>
          )}
          <div className="atlasKey">
            {total}/{data.results.length} manifests · {data.edges.length}{" "}
            matches
            <br />
            Consumer → possible provider ·{" "}
            <span>Dashed = multiple providers</span>
          </div>
        </div>
        <aside>
          <small>SELECTED REPOSITORY</small>
          <h2>{repo.name}</h2>
          <p>
            {repo.language} · {repo.status}
          </p>
          {repo.sha && (
            <a
              href={"https://github.com/" + repo.name + "/tree/" + repo.sha}
              target="_blank"
              rel="noreferrer"
            >
              Commit {repo.sha.slice(0, 10)} ↗
            </a>
          )}
          {repo.sha && (
            <button className="chain" onClick={() => mode("Files")}>
              Explore files →
            </button>
          )}
          <h3>Possible impact · {upstream.size}</h3>
          {!upstream.size && <p>No matching consumers in this selection.</p>}
          {[...upstream].map(([name, path]) => (
            <button
              className="chain"
              key={name}
              onClick={() => select(name, true)}
            >
              {[...path].reverse().join(" → ")}
            </button>
          ))}
          <h3>Direct connections · {links.length}</h3>
          {links.map((e) => (
            <div className="evidenceCard" key={e.from + ":" + e.to}>
              <small>{e.ambiguous ? "AMBIGUOUS" : "CANDIDATE"}</small>
              <p>Manifest version · {e.compatibility ?? "unknown"}</p>
              <button
                className="chain"
                onClick={() =>
                  select(e.from === selected ? e.to : e.from, true)
                }
              >
                {e.from} → {e.to}
              </button>
              <p>Dependency · {e.pkg}</p>
              {manifest(e.from)}
              <p>Package name · {e.pkg}</p>
              {manifest(e.to)}
            </div>
          ))}
          {!links.length && <p>No matching root package names.</p>}
          <details>
            <summary>
              Declared dependencies ({repo.dependencies.length})
            </summary>
            {repo.dependencies.map((dep) => (
              <div key={dep}>{dep}</div>
            ))}
          </details>
          <p>
            Only root package names are compared. Versions, source calls and
            deployment are unverified.
          </p>
        </aside>
      </div>
    </dialog>
  );
}
