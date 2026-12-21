import { useMemo, useState } from "react";
import type { CodeMap } from "../../api/discovery";
import { traceImpact } from "./impact";
import "./impact.css";

export function ImpactView({
  map,
  root,
  revision,
  link,
  exit,
  inspect,
  partial,
}: {
  map: CodeMap;
  root: number;
  revision: string;
  link: (file: string, line: number) => string;
  exit: () => void;
  inspect: (id: number) => void;
  partial: boolean;
}) {
  const trace = useMemo(() => traceImpact(map, root), [map, root]);
  const [query, search] = useState("");
  const [filter, setFilter] = useState("All paths");
  const [page, turn] = useState(0);
  const [choice, pick] = useState<number>();
  const [offset, skip] = useState(0);
  const { nodes } = map;
  const target = nodes[root];
  const rows = trace.rows.filter((r) => {
    if (filter === "Candidates" && !r.candidate) return false;
    if (filter === "Static only" && r.candidate) return false;
    if (filter === "Direct" && r.distance !== 1) return false;
    if (filter === "Indirect" && r.distance === 1) return false;
    const n = nodes[r.id];
    return (n.name + " " + n.file).toLowerCase().includes(query.toLowerCase());
  });
  const visible = rows.slice(page * 6, page * 6 + 6);
  const selected = visible.find((r) => r.id === choice) ?? visible[0];
  const steps = selected ? trace.path(selected.id) : [];
  const direct = trace.rows.filter((r) => r.distance === 1).length;
  const candidates = trace.rows.filter((r) => r.candidate).length;
  function reset(index = 0) {
    turn(index);
    pick(undefined);
    skip(0);
  }
  return (
    <div className="atlasBody sourceBody impactView">
      <div className="atlasMain">
        <div className="atlasTools">
          <button onClick={exit}>← Code graph</button>
          <input
            type="search"
            aria-label="Search dependents"
            placeholder="Find a dependent"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              reset();
            }}
          />
          <select
            aria-label="Filter impact paths"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              reset();
            }}
          >
            {[
              "All paths",
              "Static only",
              "Candidates",
              "Direct",
              "Indirect",
            ].map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </div>
        <div className="impactStats" aria-live="polite">
          <strong>
            {trace.rows.length} {trace.files ? "importers" : "callers"}
          </strong>
          <span>{direct} direct</span>
          <span>{trace.rows.length - direct} indirect</span>
          <span>{candidates} candidate paths</span>
        </div>
        <div className="impactScroll">
          <div
            className="impactFan"
            style={{ minHeight: Math.max(270, visible.length * 81) }}
          >
            <div className="impactRoot">
              <small>CHANGE TARGET</small>
              <strong>{target.name}</strong>
              <a
                href={link(target.file, target.line)}
                target="_blank"
                rel="noreferrer"
              >
                {target.file}:{target.line} ↗
              </a>
            </div>
            <svg
              aria-hidden="true"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
            >
              {visible.map((r, i) => {
                const y = (100 * (i + 0.5)) / visible.length;
                return (
                  <path
                    key={r.id}
                    d={"M0 50 C45 50 55 " + y + " 100 " + y}
                    vectorEffect="non-scaling-stroke"
                    fill="none"
                    stroke={
                      r.candidate
                        ? "#ffbf73"
                        : r.distance === 1
                          ? "#64e8e3"
                          : "#bd91ff"
                    }
                    strokeWidth={selected?.id === r.id ? 2.5 : 1.4}
                    strokeDasharray={r.candidate ? "5 4" : undefined}
                    opacity={selected?.id === r.id ? 1 : 0.55}
                  />
                );
              })}
            </svg>
            <div className="impactLeaves">
              {visible.map((r) => {
                const n = nodes[r.id];
                return (
                  <button
                    key={r.id}
                    aria-pressed={selected?.id === r.id}
                    onClick={() => {
                      pick(r.id);
                      skip(0);
                    }}
                    title={n.file + ":" + n.line}
                  >
                    <span>
                      <strong>{n.name}</strong>
                      <small
                        style={{
                          color: r.candidate
                            ? "#ffbf73"
                            : r.distance === 1
                              ? "#64e8e3"
                              : "#ceb0ff",
                        }}
                      >
                        {r.candidate ? "Candidate · " : ""}
                        {r.distance === 1 ? "Direct" : r.distance + " hops"}
                      </small>
                    </span>
                    <span>
                      {n.file}:{n.line}
                    </span>
                  </button>
                );
              })}
              {!visible.length && (
                <p>
                  {trace.rows.length
                    ? "No matches for these filters."
                    : "No incoming paths found in this scan. Unresolved links may still exist."}
                </p>
              )}
            </div>
          </div>
        </div>
        <div className="atlasKey">
          <button disabled={!page} onClick={() => reset(page - 1)}>
            Previous
          </button>
          <span aria-live="polite">
            {rows.length
              ? page * 6 +
                1 +
                "–" +
                (page * 6 + visible.length) +
                " of " +
                rows.length
              : "0 matches"}
          </span>
          <button
            disabled={(page + 1) * 6 >= rows.length}
            onClick={() => reset(page + 1)}
          >
            Next
          </button>
        </div>
      </div>
      <aside aria-label="Impact evidence">
        <small>{revision}</small>
        <h2>Impact paths</h2>
        <p>
          {trace.files ? "File imports" : "Function calls"} within this
          revision. Each curve summarizes one path. Dashed paths include a
          candidate link.
        </p>
        <p className="impactWarning">
          {partial ? "Partial scan. " : ""}
          {trace.files
            ? map.unresolvedImports + " unresolved imports"
            : map.unresolvedCalls + " unresolved calls"}
          . Coverage cannot establish release safety.
        </p>
        {selected && (
          <>
            <h3>
              {selected.candidate ? "Candidate path" : "Static path"} ·{" "}
              {steps.length} {steps.length === 1 ? "step" : "steps"}
            </h3>
            <button className="chain" onClick={() => inspect(selected.id)}>
              Inspect {nodes[selected.id].name} ↗
            </button>
            {steps.slice(offset, offset + 10).map((edge, i) => {
              const a = nodes[edge.from],
                b = nodes[edge.to];
              return (
                <div className="evidenceCard" key={edge.from}>
                  <small>
                    {offset + i + 1} · {edge.kind.toUpperCase()}
                  </small>
                  <p>
                    {a.name} → {b.name}
                  </p>
                  <a
                    href={link(a.file, edge.line)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {a.file}:{edge.line} ↗
                  </a>
                </div>
              );
            })}
            {steps.length > 10 && (
              <>
                <button disabled={!offset} onClick={() => skip(offset - 10)}>
                  Earlier steps
                </button>
                <button
                  disabled={offset + 10 >= steps.length}
                  onClick={() => skip(offset + 10)}
                >
                  Later steps
                </button>
              </>
            )}
          </>
        )}
      </aside>
    </div>
  );
}
