import { useMemo, useState, useRef, useEffect } from "react";
import type { CodeMap } from "../../api/discovery";
import { positions } from "./code-layout";
import "./code-map.css";
import type { Review } from "./topology";
import { PackageLinks } from "./package-links";
import { ImpactView } from "./impact-view";
type Repo = {
  name: string;
  sha: string;
  review: Review;
  navigate: (name: string) => void;
  back?: { name: string; go: () => void };
};
type Scan = { hit: boolean; persistent: boolean; reused: number };
export function SourceGraph({ name, sha, review, navigate, back }: Repo) {
  const [scanInfo, describe] = useState<Scan>();
  const [map, set] = useState<CodeMap>(),
    [error, fail] = useState(""),
    [attempt, retry] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    async function scan() {
      try {
        const r = await fetch("/account/discovery", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url: "https://github.com/" + name,
            sha,
            graph: true,
            clean: attempt > 0,
          }),
          signal: abort.signal,
        });
        if (!r.ok)
          throw Error(
            r.status === 429
              ? "Scan busy or GitHub rate limit reached."
              : r.status === 413
                ? "Repository tree exceeds 8 MB."
                : r.status === 422
                  ? "Parser stopped at its resource limit."
                  : "Unable to verify this public revision. Try again later.",
          );
        const result = await r.json();
        if (result.name !== name || result.sha !== sha || !result.map)
          throw Error("Unexpected revision or API version.");
        if (!abort.signal.aborted) {
          describe(result.scan);
          set(result.map);
        }
      } catch (e) {
        if (!abort.signal.aborted)
          fail(e instanceof Error ? e.message : "Scan failed.");
      }
    }
    if (sha) void scan();
    return () => abort.abort();
  }, [name, sha, attempt]);
  if (!map)
    return (
      <section className="scanStatus" role="status">
        {back && <button onClick={back.go}>Back to {back.name}</button>}
        <small>PUBLIC SOURCE · {name}</small>
        <h2>
          {!sha
            ? "No public revision available"
            : error || "Building code graph…"}
        </h2>
        {error ? (
          <button
            onClick={() => {
              fail("");
              retry(attempt + 1);
            }}
          >
            Retry
          </button>
        ) : (
          sha && (
            <>
              <progress />
              <p>
                Verifying up to 320 Go, C#, Java, Python, JS and TS files at{" "}
                {sha.slice(0, 10)}. Switch tabs to cancel.
              </p>
            </>
          )
        )}
      </section>
    );
  return (
    <Diagram
      map={map}
      review={review}
      navigate={navigate}
      back={back}
      name={name}
      sha={sha}
      scan={scanInfo}
      refresh={() => {
        set(undefined);
        retry(attempt + 1);
      }}
    />
  );
}
const palette: Record<string, string> = {
  file: "#b18aff",
  function: "#45e3e0",
  callback: "#cb76ff",
  route: "#76e99e",
  method: "#ff81c4",
  class: "#ffce78",
  type: "#779aff",
};
function Diagram({
  navigate,
  back,
  review,
  map,
  name,
  sha,
  scan,
  refresh,
}: Repo & { map: CodeMap; scan?: Scan; refresh: () => void }) {
  const { nodes } = map;
  const [impact, trace] = useState(false);
  const [layer, setLayer] = useState("All links");
  const [clustered, group] = useState(nodes.length > 1000);
  const rawEdges = useMemo(
    () =>
      map.edges.filter(
        (e) =>
          layer === "All links" ||
          (layer === "Calls" && e.kind === "calls") ||
          (layer === "HTTP routes" &&
            (e.kind === "route candidate" || e.kind === "handler candidate")) ||
          (layer === "Call candidates" && e.kind === "call candidate") ||
          (layer === "Callbacks" &&
            e.kind === "defines" &&
            nodes[e.to].kind === "callback") ||
          (layer === "Imports" &&
            (e.kind === "imports" || e.kind === "require candidate")) ||
          (layer === "Definitions" && e.kind === "defines"),
      ),
    [map, layer, nodes],
  );
  const [layout, arrange] = useState(
    nodes.length > 1000 ? "Folders" : "Network",
  );
  const folders = layout !== "Network";
  const { points, order, regions } = useMemo(
    () => positions(map, folders),
    [map, folders],
  );
  const [id, pick] = useState(order[0]),
    [query, search] = useState(""),
    [focus, limit] = useState(false);
  const [zoom, scale] = useState(1),
    [pan, move] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const scene = useRef<SVGGElement>(null);
  const pendingPan = useRef(pan);
  const current = nodes[id];
  const fileIds = useMemo(
    () =>
      new Map(
        nodes.filter((n) => n.kind === "file").map((n) => [n.file, n.id]),
      ),
    [nodes],
  );
  const sizes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of nodes)
      if (n.kind !== "file") counts.set(n.file, (counts.get(n.file) ?? 0) + 1);
    return counts;
  }, [nodes]);
  const compact = clustered && layer === "All links";
  const edges = useMemo(() => {
    if (!compact) return rawEdges;
    const project = (i: number) =>
      nodes[i].file === current?.file ? i : fileIds.get(nodes[i].file)!;
    return rawEdges.flatMap((e) => {
      const from = project(e.from),
        to = project(e.to);
      return from === to && nodes[e.from].file !== current?.file
        ? []
        : [{ ...e, from, to }];
    });
  }, [compact, current?.file, rawEdges, fileIds, nodes]);
  const involved = useMemo(
    () => new Set(edges.flatMap((e) => [e.from, e.to])),
    [edges],
  );
  const links = edges.filter((e) => e.from === id || e.to === id);
  const near = new Set([id, ...links.flatMap((e) => [e.from, e.to])]);
  const results = nodes.filter(
    (n) =>
      (layer === "All links" || involved.has(n.id)) &&
      (n.name + " " + n.file).toLowerCase().includes(query.toLowerCase()),
  );
  function select(i: number, center = true) {
    pick(i);
    search("");
    if (center) move({ x: -points[i].x * zoom, y: -points[i].y * zoom });
  }
  function magnify(by: number) {
    const next = Math.min(14, Math.max(0.5, zoom * by));
    move({ x: (pan.x * next) / zoom, y: (pan.y * next) / zoom });
    scale(next);
  }
  const link = (file: string, line: number) =>
    "https://github.com/" +
    name +
    "/blob/" +
    sha +
    "/" +
    file.split("/").map(encodeURIComponent).join("/") +
    "#L" +
    line;
  const partial =
    map.truncated ||
    map.skipped.limit ||
    map.oversized ||
    map.failed.length ||
    map.invalid.length ||
    map.unscanned ||
    map.omitted;
  const names = useMemo(() => {
    const counts = new Map<string, number>();
    for (const i of order)
      counts.set(nodes[i].name, (counts.get(nodes[i].name) ?? 0) + 1);
    return nodes.map((n) =>
      n.kind === "file" && (counts.get(n.name) ?? 0) > 1 ? n.file : n.name,
    );
  }, [order, nodes]);
  const labels = useMemo(() => {
    const visible = new Set<number>();
    const boxes: { x: number; y: number; w: number }[] = [];
    if (folders && !focus)
      for (const b of regions) {
        boxes.push({
          x: (b.x + b.w / 2) * zoom + pan.x,
          y: b.y * zoom + 21 + pan.y,
          w: (b.w * zoom) / 2,
        });
      }
    const priority = focus ? near : layer === "All links" ? order : involved;
    for (const i of [
      id,
      ...priority,
      ...(zoom > 2 && !focus && layer === "All links"
        ? nodes.map((n) => n.id)
        : []),
    ]) {
      if (i === undefined || visible.size >= 45) break;
      if (
        visible.has(i) ||
        (compact && nodes[i].kind !== "file" && nodes[i].file !== current?.file)
      )
        continue;
      const x = points[i].x * zoom + pan.x;
      const y =
        points[i].y * zoom +
        pan.y -
        (i === id ? 23 : nodes[i].kind === "file" ? 18 : 8);
      const w =
        8 +
        Math.min(i === id ? 36 : 28, names[i].length) * (i === id ? 5.7 : 4.5);
      if (
        i !== id &&
        (Math.abs(x) + w > 500 ||
          Math.abs(y) > 326 ||
          boxes.some(
            (b) => Math.abs(b.y - y) < 25 && Math.abs(b.x - x) < b.w + w,
          ))
      )
        continue;
      boxes.push({ x, y, w });
      visible.add(i);
    }
    return visible;
  }, [
    id,
    order,
    zoom,
    points,
    names,
    layer,
    involved,
    folders,
    focus,
    regions,
    pan,
    compact,
    current,
    nodes,
    near,
  ]);
  if (impact && current)
    return (
      <ImpactView
        map={map}
        root={id}
        link={link}
        revision={name + " · " + sha.slice(0, 9)}
        partial={!!partial}
        exit={() => trace(false)}
        inspect={(i) => {
          trace(false);
          setLayer("All links");
          limit(false);
          select(i);
        }}
      />
    );
  return (
    <div className="atlasBody sourceBody">
      <div className="atlasMain">
        <div className="atlasTools">
          <input
            aria-label="Search code nodes"
            placeholder="Find a file, class or function"
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && results.length) select(results[0].id);
            }}
          />
          <select
            aria-label="Relationship type"
            value={layer}
            onChange={(e) => {
              setLayer(e.target.value);
              limit(false);
              move({ x: 0, y: 0 });
              scale(1);
              search("");
            }}
          >
            {[
              "All links",
              "Calls",
              "HTTP routes",
              "Call candidates",
              "Callbacks",
              "Imports",
              "Definitions",
            ].map((kind) => (
              <option key={kind}>{kind}</option>
            ))}
          </select>
          {layer === "All links" && (
            <button
              aria-pressed={clustered}
              onClick={() => {
                group(!clustered);
                limit(false);
              }}
            >
              Group by file
            </button>
          )}
          <button
            disabled={!current}
            aria-pressed={focus}
            onClick={() => {
              limit(!focus);
              select(id);
            }}
          >
            Neighbors
          </button>
          <button
            disabled={
              !current ||
              !["file", "function", "method", "callback"].includes(current.kind)
            }
            onClick={() => trace(true)}
          >
            Trace impact
          </button>
        </div>
        <div className="plane codePlane">
          {query && (
            <div className="codeResults">
              {results.length} matches
              {results.slice(0, 50).map((n) => (
                <button
                  className="chain"
                  key={n.id}
                  onClick={() => select(n.id)}
                >
                  {n.name} · {n.file}:{n.line}
                </button>
              ))}
            </div>
          )}
          {current ? (
            <svg
              viewBox="-500 -340 1000 680"
              aria-label="Source dependency graph"
              role="group"
              onWheel={(e) => magnify(e.deltaY > 0 ? 0.85 : 1.18)}
              onPointerDown={(e) => {
                if (e.target !== e.currentTarget) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                pendingPan.current = pan;
                drag.current = { x: e.clientX, y: e.clientY };
              }}
              onLostPointerCapture={() => {
                if (drag.current) move(pendingPan.current);
                drag.current = null;
              }}
              onPointerMove={(e) => {
                if (!drag.current) return;
                const s = e.currentTarget.getScreenCTM()?.a || 1;
                const p = (pendingPan.current = {
                  x: pendingPan.current.x + (e.clientX - drag.current.x) / s,
                  y: pendingPan.current.y + (e.clientY - drag.current.y) / s,
                });
                // Pan the SVG group directly instead of rebuilding all edges on each move.
                scene.current?.setAttribute(
                  "transform",
                  "translate(" + p.x + " " + p.y + ") scale(" + zoom + ")",
                );
                drag.current = { x: e.clientX, y: e.clientY };
              }}
            >
              <g
                ref={scene}
                transform={
                  "translate(" + pan.x + " " + pan.y + ") scale(" + zoom + ")"
                }
              >
                {folders &&
                  !focus &&
                  regions.map((b, i) => {
                    const color = [
                      "#b48bff",
                      "#5be4da",
                      "#e68bff",
                      "#8dacf9",
                      "#ffc581",
                    ][i % 5];
                    const title = b.name + "  ·  " + b.files.length;
                    const max = Math.floor((b.w * zoom - 22) / 9);
                    return (
                      <g
                        key={b.name}
                        pointerEvents="none"
                        className="folderRegion"
                      >
                        <rect
                          x={b.x + 3}
                          y={b.y + 3}
                          width={Math.max(1, b.w - 6)}
                          height={Math.max(1, b.h - 6)}
                          rx={12 / zoom}
                          style={{
                            stroke: color,
                            fill: color,
                            fillOpacity: 0.055,
                            strokeOpacity: 0.48,
                          }}
                          vectorEffect="non-scaling-stroke"
                        />
                        {max >= 5 && b.h * zoom > 60 && (
                          <text
                            x={b.x + b.w / 2}
                            y={b.y + 25 / zoom}
                            fontSize={15 / zoom}
                            style={{ fill: color, fontWeight: 600 }}
                          >
                            {title.length > max
                              ? "…" + title.slice(1 - max)
                              : title}
                          </text>
                        )}
                      </g>
                    );
                  })}
                {(focus ? links : edges).map((e, i) => {
                  const a = points[e.from],
                    b = points[e.to],
                    hot = e.from === id || e.to === id;
                  const d =
                    e.from === e.to
                      ? "M" + a.x + " " + a.y + "c-26 -30 26 -30 0 0"
                      : "M" +
                        a.x +
                        " " +
                        a.y +
                        " Q" +
                        ((a.x + b.x) / 2 + (b.y - a.y) * 0.12) +
                        " " +
                        ((a.y + b.y) / 2 - (b.x - a.x) * 0.12) +
                        " " +
                        b.x +
                        " " +
                        b.y;
                  return (
                    <path
                      key={i}
                      d={d}
                      fill="none"
                      pointerEvents="none"
                      stroke={
                        e.kind === "calls"
                          ? "#60f6ee"
                          : e.kind.endsWith("candidate")
                            ? "#ffc779"
                            : e.kind === "imports"
                              ? "#ec8aff"
                              : "#9873ec"
                      }
                      strokeWidth={hot ? 2 : e.kind === "defines" ? 0.65 : 1}
                      vectorEffect="non-scaling-stroke"
                      strokeDasharray={
                        e.kind.endsWith("candidate") ? "4 3" : undefined
                      }
                      opacity={
                        hot
                          ? folders && !focus
                            ? 0.62
                            : 1
                          : folders && !focus
                            ? 0.17
                            : e.kind === "defines"
                              ? 0.32
                              : 0.48
                      }
                    />
                  );
                })}
                {nodes.map((n) => {
                  if (compact && n.kind !== "file" && n.file !== current?.file)
                    return null;
                  if (focus && !near.has(n.id)) return null;
                  if (
                    layer !== "All links" &&
                    !involved.has(n.id) &&
                    id !== n.id
                  )
                    return null;
                  const p = points[n.id],
                    file = n.kind === "file",
                    selected = n.id === id;
                  const r =
                    (file
                      ? compact
                        ? 6 + Math.min(9, Math.sqrt(sizes.get(n.file) ?? 0))
                        : 6
                      : nodes.length > 1000 && !focus
                        ? n.kind === "callback"
                          ? 1.65
                          : 2.55
                        : 3.8) / Math.sqrt(zoom);
                  return (
                    <g
                      key={n.id}
                      role="button"
                      aria-label={
                        n.kind + " " + n.name + " " + n.file + ":" + n.line
                      }
                      tabIndex={0}
                      transform={"translate(" + p.x + " " + p.y + ")"}
                      onClick={() => select(n.id, false)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") select(n.id);
                      }}
                      className="codeDot"
                    >
                      <title>
                        {n.kind} · {n.name} · {n.file}:{n.line}
                      </title>
                      {selected && (
                        <circle
                          r={r + 6 / zoom}
                          stroke="white"
                          strokeWidth={2 / zoom}
                          fill="#b373fe55"
                        />
                      )}
                      <circle r={r} fill={palette[n.kind]} />
                      {!selected && labels.has(n.id) && (
                        <text y={-r - 4 / zoom} fontSize={13 / zoom}>
                          {names[n.id].slice(-28)}
                        </text>
                      )}
                    </g>
                  );
                })}
                <text
                  className="currentLabel"
                  x={points[id].x}
                  y={points[id].y - 23 / zoom}
                  fontSize={17 / zoom}
                >
                  {names[id].slice(-36)}
                </text>
              </g>
            </svg>
          ) : (
            <p className="scanStatus">No files parsed. Review scan coverage.</p>
          )}
          <div className="mapControls">
            <button aria-label="Zoom out code" onClick={() => magnify(0.8)}>
              −
            </button>
            <button
              onClick={() => {
                scale(1);
                move({ x: 0, y: 0 });
              }}
            >
              Reset view
            </button>
            <button aria-label="Zoom in code" onClick={() => magnify(1.25)}>
              +
            </button>
          </div>
        </div>
        <div className="atlasKey">
          {Object.entries(palette).map(([k, c]) => (
            <span key={k} style={{ color: c }}>
              ● {k}
            </span>
          ))}
          <span>Dashed · candidate</span>
        </div>
      </div>
      <aside>
        {back && (
          <button className="chain" onClick={back.go}>
            Back to {back.name}
          </button>
        )}
        <small>
          {name} · {sha.slice(0, 9)}
        </small>
        <h2>
          {nodes.length} nodes · {map.edges.length} links
        </h2>
        <select
          aria-label="Graph layout"
          style={{ width: "100%" }}
          value={layout}
          onChange={(e) => {
            const value = e.target.value;
            arrange(value === "Network" ? value : "Folders");
            limit(false);
            const box = regions.find((b) => b.name === value);
            const z = box ? Math.min(14, 925 / box.w, 615 / box.h) : 1;
            scale(z);
            move(
              box
                ? { x: -(box.x + box.w / 2) * z, y: -(box.y + box.h / 2) * z }
                : { x: 0, y: 0 },
            );
            if (box) {
              pick(box.files[0]);
              setLayer("All links");
              search("");
            }
          }}
        >
          <option value="Network">Network layout</option>
          <option value="Folders">Folder layout</option>
          <optgroup label="Zoom to folder">
            {regions.map((b) => (
              <option key={b.name} value={b.name}>
                {b.name} · {b.files.length} files
              </option>
            ))}
          </optgroup>
        </select>
        {compact && (
          <p>
            Grouped by file. Select a file to expand its symbols. Other
            endpoints show their containing file.
          </p>
        )}
        {layer !== "All links" && (
          <p>
            {layer} · {edges.length} matching links
          </p>
        )}
        {layer === "HTTP routes" && (
          <p>
            Candidate registrations with literal paths. Test and example
            handlers may appear. Mounted paths and runtime exposure are unknown.
          </p>
        )}
        {map.packages && (
          <PackageLinks
            navigate={navigate}
            map={map}
            name={name}
            review={review}
            link={link}
            show={(i) => {
              setLayer("All links");
              limit(false);
              group(true);
              select(i);
            }}
          />
        )}
        {scan && (
          <>
            <p role="status">
              {scan.hit
                ? "Reopened verified graph"
                : scan.reused
                  ? scan.reused + " unchanged files reused"
                  : "Fresh scan"}{" "}
              · {scan.persistent ? "Saved locally" : "Session only"}
            </p>
            <button
              onClick={refresh}
              title="Download and analyze this commit again"
            >
              Rebuild from source
            </button>
          </>
        )}
        <details open={!current}>
          <summary>
            {partial ? "Partial scan" : "Scan coverage"} · {order.length}/
            {map.eligible} eligible files{" "}
            {map.goFiles ? " / " + map.goFiles + " Go files" : ""}
            {map.csharpFiles ? " / " + map.csharpFiles + " C# files" : ""}
            {map.javaFiles ? " · " + map.javaFiles + " Java files" : ""}
            {map.pythonFiles ? " · " + map.pythonFiles + " Python files" : ""}
          </summary>
          <p>
            {map.goUnavailable && (
              <strong>Go parser stopped. Go files skipped. </strong>
            )}
            {map.csharpUnavailable && (
              <strong>Roslyn unavailable or stopped. C# files skipped. </strong>
            )}
            {map.javaUnavailable && (
              <strong>
                Java parser unavailable or stopped. Java files were
                skipped.{" "}
              </strong>
            )}
            {map.pythonUnavailable && (
              <strong>
                Python parser unavailable or stopped. Python files were
                skipped.{" "}
              </strong>
            )}
            {map.unscanned} over budget · {map.oversized} oversized ·{" "}
            {map.failed.length} unavailable · {map.invalid.length} parse
            failures · {map.omitted} omitted graph entries
          </p>
          <p>
            {map.lfs?.length ? (
              <strong>{map.lfs.length} Git LFS pointers skipped. </strong>
            ) : null}
            {map.submodules ? (
              <strong>{map.submodules} submodules skipped. </strong>
            ) : null}
            {map.truncated ? "Tree truncated. " : ""}
            {map.skipped.limit} beyond tree limit · {map.skipped.excluded}{" "}
            excluded · {map.skipped.unsafe} unsupported
          </p>
          <p>
            {map.unresolvedImports} unresolved imports · {map.unresolvedCalls}{" "}
            unresolved calls. Static Go, C#, Java, Python and JS/TS links are
            inferred without project config. Method links identify static
            declarations. Runtime dispatch can differ.
          </p>
          {[...map.invalid, ...map.failed].map((p) => (
            <div key={p}>{p}</div>
          ))}
        </details>
        {map.reasons && map.unresolvedCalls > 0 && (
          <details>
            <summary>Unresolved calls · {map.unresolvedCalls}</summary>
            {map.scopes && (
              <>
                <small>STATIC CALLS BY FILE PATH</small>
                {Object.entries(map.scopes).map(([scope, item]) => (
                  <p key={scope}>
                    {scope} · {item.resolved} resolved · {item.unresolved}{" "}
                    unresolved
                  </p>
                ))}
              </>
            )}
            <p>
              Up to three examples per reason. CommonJS candidates are included
              here.
            </p>
            {Object.entries(map.reasons)
              .sort((a, b) => b[1].count - a[1].count)
              .map(([reason, group]) => (
                <div className="evidenceCard" key={reason}>
                  <strong>
                    {reason} · {group.count}
                  </strong>
                  {group.examples.map((s, i) => (
                    <div key={i}>
                      <a
                        href={link(s.file, s.line)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {s.file}:{s.line} ↗
                      </a>
                    </div>
                  ))}
                </div>
              ))}
          </details>
        )}
        {current && (
          <>
            <h3>
              {current.role?.toUpperCase() ?? current.kind.toUpperCase()} ·{" "}
              {names[id]}
            </h3>
            <a
              href={link(current.file, current.line)}
              target="_blank"
              rel="noreferrer"
            >
              {current.file}:{current.line} ↗
            </a>
            <h3>Connections · {links.length}</h3>
            {!links.length && (
              <p>No matching connections for this node in the scanned files.</p>
            )}
            {links.map((e, i) => {
              const a = nodes[e.from],
                b = nodes[e.to];
              return (
                <div className="evidenceCard" key={i}>
                  <small>{e.kind.toUpperCase()}</small>
                  <button
                    className="chain"
                    onClick={() => select(id === e.from ? e.to : e.from)}
                  >
                    {names[a.id]} → {names[b.id]}
                  </button>
                  <a
                    href={link(a.file, e.line)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {a.file}:{e.line} ↗
                  </a>
                </div>
              );
            })}
          </>
        )}
      </aside>
    </div>
  );
}
