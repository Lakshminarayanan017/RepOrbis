import { Flow } from "./flow";
import { useState, useMemo, type ReactNode } from "react";
import type { WorkspaceGraph, Repo } from "./workspace-graph";
import { modelIndex } from "./model-index";
export function Models({
  graph: g,
  proof,
  back,
}: {
  graph: WorkspaceGraph;
  proof: (r: Repo, file: string, line: number) => ReactNode;
  back: () => void;
}) {
  const index = useMemo(() => modelIndex(g), [g]);
  const [query, search] = useState("");
  const [choice, pick] = useState<(typeof g.models)[number]>();
  const [limit, show] = useState(100);
  const [origin, trace] = useState<number>();
  if (origin !== undefined)
    return (
      <Flow
        graph={g}
        initial={origin}
        proof={proof}
        backLabel="Back to models"
        back={() => trace(undefined)}
      />
    );
  const rows = g.models.filter((m) =>
    [m.repo.name, m.file, m.name, m.table]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const model = choice && rows.includes(choice) ? choice : rows[0];
  const info = model && index.inspect(model);
  function jump(m: (typeof g.models)[number]) {
    search("");
    pick(m);
    show(Math.max(100, g.models.indexOf(m) + 1));
  }
  return (
    <div className="flowView modelView">
      <section>
        <div className="flowHead">
          <h2>Data models</h2>
          <button onClick={back}>All services</button>
        </div>
        <p className="flowStats">
          {g.models.length} models · {g.database.length} Prisma sites
        </p>
        <small>
          {g.schemaGaps} skipped schema files · {index.unmatched} unlinked sites
          · {g.partial} partial scans
        </small>
        <input
          type="search"
          aria-label="Find data model"
          placeholder="Model, table, file or repository"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            pick(undefined);
            show(100);
          }}
        />
        <div className="flowList">
          {rows.slice(0, limit).map((m) => (
            <button
              key={JSON.stringify([m.repo.name, m.file, m.line])}
              aria-pressed={model === m}
              onClick={() => pick(m)}
            >
              <b>Model</b>
              <span>
                {m.name}
                <small>
                  {m.repo.name} · {m.file}:{m.line}
                </small>
              </span>
            </button>
          ))}
          {rows.length > limit && (
            <button onClick={() => show(limit + 100)}>More</button>
          )}
          {!rows.length && (
            <p>
              {query
                ? "No matching model."
                : "No supported Prisma model declarations found. Check schema coverage."}
            </p>
          )}
        </div>
      </section>
      <aside
        aria-label="Model evidence"
        key={model ? g.models.indexOf(model) : -1}
      >
        {model && info && (
          <>
            <small>
              {model.repo.name} · {model.file}:{model.line}
            </small>
            <h2>{model.name}</h2>
            {proof(model.repo, model.file, model.line)}
            {model.table && (
              <p>
                Mapped table <strong>{model.table}</strong>
              </p>
            )}
            <h3>Fields and relations</h3>
            {info.fields.map((f) => (
              <div className="svcProof" key={f.line}>
                <strong>{f.name}</strong>{" "}
                {f.target ? (
                  <button onClick={() => jump(f.target!)}>
                    {f.type}
                    {f.arity}
                  </button>
                ) : (
                  f.type + f.arity
                )}
                {f.id ? " · ID" : ""}
                {f.target
                  ? " · Relation"
                  : f.relation
                    ? " · Unresolved relation"
                    : ""}
                <details>
                  <summary>Line {f.line}</summary>
                  {proof(model.repo, model.file, f.line)}
                </details>
              </div>
            ))}
            <h3>Possible access sites · {info.sites.length}</h3>
            <p>
              {info.withheld
                ? "Links withheld due to duplicate names or incomplete schema coverage."
                : "Matched by repository and Prisma delegate name. Client configuration and runtime use are unverified."}
            </p>
            {info.sites.map((d, i) => {
              const n = g.nodes[d.caller];
              return (
                <div className="svcProof" key={i}>
                  <small>
                    {d.action.toUpperCase()} · {d.model}.{d.method}
                  </small>
                  <button onClick={() => trace(d.caller)}>
                    Trace {n.name}
                  </button>
                  {proof(n.repo, n.file, d.line)}
                </div>
              );
            })}
            {info.peers.length > 0 && (
              <>
                <h3>Same table mapping elsewhere</h3>
                <p>These names alone cannot establish a shared database.</p>
                {info.peers.map((m, i) => (
                  <button key={i} onClick={() => jump(m)}>
                    {m.repo.name} · {m.name}
                  </button>
                ))}
              </>
            )}
          </>
        )}
      </aside>
    </div>
  );
}
