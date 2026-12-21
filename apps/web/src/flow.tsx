import { useMemo, useState, type ReactNode } from "react";
import type { Repo, WorkspaceGraph } from "./workspace-graph";
import { flowIndex, type Destination } from "./flow-index";
import "./flow.css";

export function Flow({
  graph: g,
  initial,
  proof,
  back,
  backLabel = "All services",
}: {
  graph: WorkspaceGraph;
  initial: number;
  proof: (repo: Repo, file: string, line: number) => ReactNode;
  back: () => void;
  backLabel?: string;
}) {
  const trace = useMemo(() => flowIndex(g), [g]);
  const [start, pick] = useState(initial);
  const [query, search] = useState("");
  const [limit, show] = useState(200);
  const [filter, find] = useState("");
  const [chosen, choose] = useState<Destination>();
  const [candidates, include] = useState(true);
  const roots = useMemo(
    () =>
      g.nodes.filter((n) =>
        [n.name, n.role, n.repo.name, n.file + ":" + n.line]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      ),
    [g, query],
  );
  const root = roots.find((n) => n.id === start) ?? roots[0];
  const options = roots.slice(0, limit);
  if (root && !options.includes(root)) options.unshift(root);
  const result = useMemo(
    () => (root ? trace(root.id, candidates) : null),
    [root, trace, candidates],
  );
  const items =
    result?.destinations.filter((d) =>
      [d.kind, d.label, d.reason, g.nodes[d.id].repo.name]
        .join(" ")
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
    ) ?? [];
  const selected = chosen && items.includes(chosen) ? chosen : items[0];
  const path = selected ? result!.path(selected.id) : [];
  function location(id: number, line: number) {
    const n = g.nodes[id];
    return (
      <details>
        <summary>
          {n.file}:{line}
        </summary>
        {proof(n.repo, n.file, line)}
      </details>
    );
  }
  function reset() {
    choose(undefined);
    find("");
  }
  return (
    <div className="flowView">
      <section>
        <div className="flowHead">
          <h2>Request flows</h2>
          <button onClick={back}>{backLabel}</button>
        </div>
        <label>
          Start from a route, function or file
          <input
            type="search"
            placeholder="Search name, repository or file"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              show(200);
              reset();
            }}
          />
        </label>
        <select
          aria-label="Flow origin"
          value={root?.id ?? ""}
          onChange={(e) => {
            pick(Number(e.target.value));
            reset();
          }}
        >
          {options.map((n) => (
            <option key={n.id} value={n.id}>
              {n.name} · {n.repo.name} · {n.file}:{n.line}
            </option>
          ))}
        </select>
        {roots.length > options.length && (
          <button onClick={() => show(limit + 200)}>
            More origins ({options.length} of {roots.length})
          </button>
        )}
        <label>
          <input
            type="checkbox"
            checked={candidates}
            onChange={(e) => {
              include(e.target.checked);
              reset();
            }}
          />{" "}
          Include candidate links
        </label>
        {result && (
          <div className="flowStats">
            {result.count} nodes · {result.repos} repositories ·{" "}
            {result.destinations.filter((d) => d.kind === "Gap").length} gaps
          </div>
        )}
        {result?.limited && (
          <p role="status">Stopped at 500 nodes. Results are partial.</p>
        )}
        {!!result?.withheld && (
          <p>
            {result.withheld} candidate{" "}
            {result.withheld === 1 ? "link" : "links"} hidden.
          </p>
        )}
        <input
          type="search"
          aria-label="Filter destinations"
          placeholder="Find reads, writes, gaps or code"
          value={filter}
          onChange={(e) => {
            find(e.target.value);
            choose(undefined);
          }}
        />
        <div
          className="flowList"
          key={root?.id + "-" + filter + "-" + candidates}
        >
          {items.map((d, i) => (
            <button
              key={i}
              aria-pressed={d === selected}
              onClick={() => choose(d)}
            >
              <b data-kind={d.kind}>{d.kind}</b>
              <span>
                {d.label}
                <small>
                  {g.nodes[d.id].repo.name} · {g.nodes[d.id].file}:{d.line}
                </small>
              </span>
            </button>
          ))}
          {!items.length && (
            <p>
              {!root
                ? "No matching origin."
                : filter
                  ? "No matching destinations."
                  : "No downstream evidence in this scope."}
            </p>
          )}
        </div>
      </section>
      <aside
        aria-label="Flow evidence"
        key={
          root?.id +
          "-" +
          items.indexOf(selected!) +
          "-" +
          filter +
          "-" +
          candidates
        }
      >
        <small>SHORTEST DETECTED PATH</small>
        <h2>{selected?.label ?? root?.name ?? "Choose an origin"}</h2>
        <p>
          Static source evidence only. Runtime order and data flow are
          unverified.
        </p>
        <small>
          Workspace · {g.partial} partial scans · {g.unresolved} unresolved
          calls · {g.contractGaps} skipped contract items
        </small>
        {root && selected && (
          <>
            <p className="flowStats">
              {path.length} links ·{" "}
              {path.filter((e) => e.kind !== "calls").length} candidates
            </p>
            <ol>
              {[root.id, ...path.map((e) => e.to)].map((id, i) => {
                const n = g.nodes[id],
                  edge = path[i];
                return (
                  <li key={id}>
                    <small>
                      {n.repo.name} · {n.role ?? n.kind}
                    </small>
                    <strong>{n.name}</strong>
                    {location(id, n.line)}
                    {edge && (
                      <div
                        className="flowEdge"
                        data-direct={edge.kind === "calls"}
                      >
                        {edge.kind === "calls" ? "Direct call" : edge.kind}
                        {edge.channel && " · " + edge.channel}
                        {edge.subscription && (
                          <span>
                            Subscription ·{" "}
                            {g.nodes[edge.subscription.caller].repo.name}
                            {location(
                              edge.subscription.caller,
                              edge.subscription.line,
                            )}
                            {edge.subscription.runLine &&
                              location(
                                edge.subscription.caller,
                                edge.subscription.runLine,
                              )}
                          </span>
                        )}
                        {edge.pkg ? " · " + edge.pkg : ""}
                        {edge.pin ? " · lock " + edge.pin : ""}
                        {edge.line !== n.line && location(id, edge.line)}
                      </div>
                    )}
                  </li>
                );
              })}
              {selected.kind !== "Code" && (
                <li>
                  <small>
                    {selected.reason ?? "Prisma " + selected.kind.toLowerCase()}
                  </small>
                  <strong>{selected.label}</strong>
                  {location(selected.id, selected.line)}
                </li>
              )}
            </ol>
          </>
        )}
      </aside>
    </div>
  );
}
