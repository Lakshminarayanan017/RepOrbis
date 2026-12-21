import { Ask, Changes, type Revision } from "./review-tools";
import { syncWorkspace } from "./revisions";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  loadWorkspace,
  combine,
  workspaceImpact,
  type WorkspaceGraph,
  type Repo,
} from "./workspace-graph";
import type { Review } from "./topology";
import "./workspace.css";
import { Network } from "./network";
import { Services } from "./services";
import sample from "./shop-example.json";
import type { CodeMap } from "../../api/discovery";

export function WorkspaceExample({ close }: { close: () => void }) {
  const [tool, showTool] = useState("");
  const [overview, toggle] = useState(location.hash === "#network-example");
  const [services, contracts] = useState(
    ["#services-example", "#flow-example", "#events-example"].includes(
      location.hash,
    ),
  );
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = modal.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const graph = useMemo(
    () =>
      combine(
        { results: sample.results, edges: sample.edges } as Review,
        new Map(sample.maps as [string, CodeMap][]),
      ),
    [],
  );
  return (
    <dialog
      ref={modal}
      className="atlas"
      aria-label="Workspace example"
      onCancel={close}
    >
      <div className="atlasTop">
        <div>
          <small>REPORBIS / LOCAL EXAMPLE · 4 SYNTHETIC REPOSITORIES</small>
          <h2>
            {services
              ? "API services"
              : overview
                ? "Workspace network"
                : "Workspace impact"}
          </h2>
        </div>
        <button
          aria-pressed={tool === "changes"}
          onClick={() => showTool(tool === "changes" ? "" : "changes")}
        >
          Breaking changes
        </button>
        <button
          aria-pressed={tool === "ask"}
          onClick={() => showTool(tool === "ask" ? "" : "ask")}
        >
          Ask RepOrbis
        </button>
        <button
          aria-pressed={services}
          onClick={() => {
            showTool("");
            contracts(!services);
          }}
        >
          {services ? "Back to workspace" : "Services"}
        </button>
        {!services && (
          <button
            onClick={() => {
              showTool("");
              toggle(!overview);
            }}
          >
            {overview ? "Impact paths" : "Network overview"}
          </button>
        )}
        <button onClick={close}>Close example</button>
      </div>
      {tool === "ask" ? (
        <Ask g={graph} example />
      ) : tool === "changes" ? (
        <Changes g={graph} example />
      ) : services ? (
        <Services
          graph={graph}
          example
          initialEvents={location.hash === "#events-example"}
          initialFlow={location.hash === "#flow-example"}
        />
      ) : overview ? (
        <Network graph={graph} example />
      ) : (
        <Explorer graph={graph} example />
      )}
    </dialog>
  );
}

function source(r: Repo, file: string, line: number) {
  return (
    "https://github.com/" +
    r.name +
    "/blob/" +
    r.sha +
    "/" +
    file.split("/").map(encodeURIComponent).join("/") +
    "#L" +
    line
  );
}
export function Workspace({
  review,
  update,
}: {
  review: Review;
  update: (next: Review) => void;
}) {
  const [revision, save] = useState<Revision>();
  const [tool, showTool] = useState("");
  const [overview, toggle] = useState(false);
  const [services, contracts] = useState(false);
  const [graph, set] = useState<WorkspaceGraph>();
  const [message, report] = useState(
    "Scan the selected public revisions to trace callers across repositories.",
  );
  const [busy, loading] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function scan(sync = false) {
    save(undefined);
    showTool("");
    set(undefined);
    loading(true);
    const controller = new AbortController();
    request.current = controller;
    try {
      if (sync && graph) {
        const next = await syncWorkspace(review, controller.signal, report);
        if (controller.signal.aborted) return;
        save({
          before: graph,
          from: review.results,
          to: next.review.results,
          changed: next.changed,
          ...next.stats,
        });
        update(next.review);
        set(next.graph);
        showTool("changes");
      } else {
        const view = await loadWorkspace(review, controller.signal, report);
        if (!controller.signal.aborted) set(view);
      }
    } catch (e) {
      if (!controller.signal.aborted)
        report(e instanceof Error ? e.message : "Unable to scan.");
    } finally {
      if (!controller.signal.aborted) loading(false);
    }
  }
  const count = review.results.filter((r) => r.sha).length;
  if (!graph)
    return (
      <section className="scanStatus" role="status">
        <small>
          WORKSPACE · {count} OF {review.results.length} REVISIONS AVAILABLE
        </small>
        <h2>{message}</h2>
        {busy ? (
          <>
            <progress />
            <br />
            <button
              onClick={() => {
                request.current?.abort();
                loading(false);
                report("Scan canceled.");
              }}
            >
              Cancel scan
            </button>
          </>
        ) : (
          <button disabled={!count} onClick={() => scan()}>
            Build workspace graph
          </button>
        )}
      </section>
    );
  const summary = (
    <div className="wsSummary">
      <strong>
        {count}/{review.results.length} repositories
      </strong>
      <span>
        Candidate links · {graph.crossings} package · {graph.http.length} HTTP ·{" "}
        {graph.events.links.length} messaging
      </span>
      <span>{graph.conflicts} lock conflicts</span>
      <button
        aria-pressed={tool === "changes"}
        onClick={() => showTool(tool === "changes" ? "" : "changes")}
      >
        Breaking changes
      </button>
      <button
        aria-pressed={tool === "ask"}
        onClick={() => showTool(tool === "ask" ? "" : "ask")}
      >
        Ask RepOrbis
      </button>
      <button onClick={() => scan(true)}>Sync latest</button>
      <button
        aria-pressed={services}
        onClick={() => {
          showTool("");
          contracts(!services);
        }}
      >
        {services ? "Back to workspace" : "Services"}
      </button>
      {!services && !!graph.nodes.length && (
        <button
          onClick={() => {
            showTool("");
            toggle(!overview);
          }}
        >
          {overview ? "Impact paths" : "Network overview"}
        </button>
      )}
      <button onClick={() => scan()}>Recheck workspace</button>
    </div>
  );
  if (tool)
    return (
      <div className="wsShell">
        {summary}
        {tool === "ask" ? (
          <Ask g={graph} />
        ) : (
          <Changes g={graph} revision={revision} />
        )}
      </div>
    );
  if (services)
    return (
      <div className="wsShell">
        {summary}
        <Services graph={graph} />
      </div>
    );
  if (overview && graph.nodes.length)
    return (
      <div className="wsShell">
        {summary}
        <Network graph={graph} example={false} />
      </div>
    );
  if (!graph.targets.length)
    return (
      <div className="scanStatus">
        {summary}
        <h2>No matched package calls</h2>
        {!!(graph.http.length || graph.events.links.length) && (
          <p>
            Open Services to explore {graph.http.length} HTTP and{" "}
            {graph.events.links.length} messaging candidates.
          </p>
        )}
        <p>
          Check package names, versions and entry points. Missing links do not
          rule out dependencies.
        </p>
      </div>
    );
  return (
    <div className="wsShell">
      {summary}
      <Explorer graph={graph} />
    </div>
  );
}

function Explorer({
  graph: g,
  example = false,
}: {
  graph: WorkspaceGraph;
  example?: boolean;
}) {
  const [root, choose] = useState(g.targets[0]);
  const [query, find] = useState("");
  const [selected, pick] = useState<number | undefined>(() =>
    example ? g.nodes.find((n) => n.name === "buyNow")?.id : undefined,
  );
  function snippet(repo: Repo, line: number) {
    const code = (sample.sources as Record<string, string>)[repo.packageName];
    return (
      <div className="wsSnippet">
        {repo.name} · index.js:{line}
        <code>{code.split("\n")[line - 1]}</code>
      </div>
    );
  }
  const [offset, shift] = useState(0);
  const [page, turn] = useState(0);
  const trace = useMemo(() => workspaceImpact(g, root), [g, root]);
  const target = g.nodes[root];
  const label = (id: number) =>
    g.nodes[id].repo.name + " / " + g.nodes[id].name;
  const matches = trace.rows.filter((r) =>
    (label(r.id) + " " + g.nodes[r.id].file)
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const active =
    matches.find((r) => r.id === selected) ??
    matches.find((r) => g.nodes[r.id].repo !== target.repo) ??
    matches[0];
  const steps = active ? trace.path(active.id) : [];
  const chain = [root, ...steps.map((e) => e.from).reverse()];
  const remote = trace.rows.filter((r) => g.nodes[r.id].repo !== target.repo);
  function select(id: number) {
    if (!matches.some((r) => r.id === id)) {
      find("");
      turn(0);
    }
    pick(id);
    shift(0);
  }
  const incoming = useMemo(() => {
    const index = new Map<number, Set<number>>();
    for (const edge of g.edges) {
      const list = index.get(edge.to) ?? new Set<number>();
      list.add(edge.from);
      index.set(edge.to, list);
    }
    return index;
  }, [g]);
  // Each visible column fans out from one node on the selected path.
  const cols = [[chain[offset]]];
  for (let col = 1; col < 3; col++) {
    const parent = chain[offset + col - 1];
    if (parent === undefined) break;
    const children = incoming.get(parent);
    const next = chain[offset + col];
    const peers = Array.from(children ?? []).filter(
      (id) => id !== next && !chain.slice(offset, offset + col).includes(id),
    );
    if (!peers.length && next === undefined) break;
    cols.push((next === undefined ? peers : [next, ...peers]).slice(0, 5));
  }
  const displayed = new Set(cols.flat());
  const localEdges = g.edges.filter(
    (e) => displayed.has(e.from) && displayed.has(e.to),
  );
  const y = (col: number, i: number) =>
    275 + (i - (cols[col].length - 1) / 2) * 98;
  const x = (col: number) => 24 + col * 300 + (3 - cols.length) * 150;
  return (
    <div className="atlasBody sourceBody workspace">
      <div className="atlasMain">
        <div className="atlasTools">
          <select
            aria-label="Workspace change target"
            value={root}
            onChange={(e) => {
              choose(Number(e.target.value));
              find("");
              pick(undefined);
              shift(0);
              turn(0);
            }}
          >
            {g.targets.map((id) => (
              <option key={id} value={id}>
                {label(id)} · {g.nodes[id].file}:{g.nodes[id].line}
              </option>
            ))}
          </select>
          <input
            aria-label="Search workspace callers"
            placeholder="Find caller or repository"
            type="search"
            value={query}
            onChange={(e) => {
              find(e.target.value);
              pick(undefined);
              shift(0);
              turn(0);
            }}
          />
        </div>
        <div className="wsCanvas">
          <svg
            viewBox="0 0 875 550"
            role="group"
            aria-label="Cross-repository call graph"
          >
            {cols.map((ids, col) => (
              <g key={col}>
                <text
                  x={x(col) + 110}
                  y="24"
                  textAnchor="middle"
                  fill="#c5a6fb"
                  fontSize="12"
                  letterSpacing="2"
                >
                  {offset + col === 0
                    ? "CHANGE TARGET"
                    : "CALLER LEVEL " + (offset + col)}
                </text>
                {ids.map((id, i) => {
                  const n = g.nodes[id],
                    parent = chain[offset + col - 1];
                  const links = localEdges.filter(
                    (e) => e.from === id && e.to === parent,
                  );
                  const candidate =
                    links.length && !links.some((e) => e.kind === "calls");
                  const color =
                    col === 0 ? "#c5a0ff" : candidate ? "#ffc27d" : "#55e0dc";
                  const cx = x(col),
                    cy = y(col, i);
                  const hot = chain[offset + col] === id;
                  return (
                    <g key={id}>
                      {col > 0 && (
                        <path
                          d={
                            "M" +
                            (cx - 80) +
                            " " +
                            y(col - 1, 0) +
                            " C" +
                            (cx - 36) +
                            " " +
                            y(col - 1, 0) +
                            " " +
                            (cx - 47) +
                            " " +
                            cy +
                            " " +
                            cx +
                            " " +
                            cy
                          }
                          fill="none"
                          stroke={color}
                          strokeWidth={hot ? 2.5 : 1.4}
                          strokeDasharray={candidate ? "5 4" : undefined}
                          opacity={hot ? 1 : 0.68}
                        />
                      )}
                      <g
                        transform={"translate(" + cx + " " + cy + ")"}
                        role="button"
                        aria-label={label(id)}
                        tabIndex={0}
                        className="wsNode"
                        onClick={() => id !== root && select(id)}
                        onKeyDown={(e) => {
                          if (
                            id !== root &&
                            (e.key === "Enter" || e.key === " ")
                          ) {
                            e.preventDefault();
                            select(id);
                          }
                        }}
                      >
                        <title>
                          {label(id)} · {n.file}:{n.line}
                        </title>
                        <rect
                          y="-39"
                          width="220"
                          height="78"
                          rx="13"
                          stroke={color}
                          strokeOpacity={hot ? 1 : 0.48}
                          fill={hot ? "#302146" : "#18122a"}
                        />
                        <circle cx="0" cy="0" r="4" fill={color} />
                        <text x="14" y="-16" fill={color} fontSize="12">
                          {n.repo.name.slice(-26)}
                        </text>
                        <text
                          x="14"
                          y="6"
                          fontSize="16"
                          fontWeight="600"
                          fill="#fff"
                        >
                          {n.name.slice(0, 21)}
                        </text>
                        <text x="14" y="25" fill="#c3b2d7" fontSize="12">
                          {n.file.slice(-23)}:{n.line}
                        </text>
                      </g>
                    </g>
                  );
                })}
              </g>
            ))}
          </svg>
        </div>
        <div className="atlasKey">
          <span>Dashed · candidate</span>Solid · static call
          <button disabled={!offset} onClick={() => shift(offset - 2)}>
            Earlier
          </button>
          <button
            disabled={offset + 2 >= steps.length}
            onClick={() => shift(offset + 2)}
          >
            Further
          </button>
        </div>
        <div className="wsRows">
          <div>
            <strong>{matches.length} matching callers</strong> · {remote.length}{" "}
            external across{" "}
            {new Set(remote.map((r) => g.nodes[r.id].repo.name)).size}{" "}
            repositories
          </div>
          {matches.slice(page * 4, page * 4 + 4).map((r) => (
            <button
              key={r.id}
              aria-pressed={active?.id === r.id}
              onClick={() => select(r.id)}
            >
              {label(r.id)} · {r.distance} {r.distance === 1 ? "hop" : "hops"}
            </button>
          ))}
          {matches.length > 4 && (
            <>
              <button disabled={!page} onClick={() => turn(page - 1)}>
                Previous
              </button>
              <button
                disabled={page * 4 + 4 >= matches.length}
                onClick={() => turn(page + 1)}
              >
                Next
              </button>
            </>
          )}
        </div>
      </div>
      <aside aria-label="Workspace evidence">
        <small>
          {example
            ? "SAMPLE SOURCE"
            : "PINNED SOURCE · " + target.repo.sha.slice(0, 9)}
        </small>
        <h2>{target.name}</h2>
        {example ? (
          snippet(target.repo, target.line)
        ) : (
          <a
            href={source(target.repo, target.file, target.line)}
            target="_blank"
            rel="noreferrer"
          >
            {target.repo.name} · {target.file}:{target.line} ↗
          </a>
        )}
        <p>
          Up to five callers per column. Select any result below the graph to
          show its path.
        </p>
        <p className="wsWarning">
          {g.partial} partial scans · {g.unresolved} unresolved calls. Version
          matches cannot prove deployment.
        </p>
        {active && (
          <>
            <h3>
              {active.candidate ? "Candidate" : "Static"} path · {steps.length}{" "}
              {steps.length === 1 ? "step" : "steps"}
            </h3>
            {steps
              .slice()
              .reverse()
              .slice(offset, offset + 2)
              .map((e, i) => {
                const a = g.nodes[e.from],
                  b = g.nodes[e.to];
                return (
                  <div key={i} className="evidenceCard">
                    <small>
                      {e.pkg ? "PACKAGE · " + e.pkg : e.kind.toUpperCase()}
                    </small>
                    <p>
                      {a.name} → {b.name}
                    </p>
                    {example ? (
                      snippet(a.repo, e.line)
                    ) : (
                      <a
                        href={source(a.repo, a.file, e.line)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {a.repo.name} · {a.file}:{e.line} ↗
                      </a>
                    )}
                    {e.pkg && !example && (
                      <p>
                        {e.pin ? (
                          <a
                            href={source(a.repo, "package-lock.json", 1)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            npm lock matches {e.pin} ↗
                          </a>
                        ) : (
                          "Lock version unknown"
                        )}
                      </p>
                    )}
                  </div>
                );
              })}
          </>
        )}
      </aside>
    </div>
  );
}
