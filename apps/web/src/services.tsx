import { Events } from "./events";
import { Models } from "./models";
import { Flow } from "./flow";
import { useMemo, useState } from "react";
import { serviceIndex, status, handlerEvidence } from "./service-index";
import type { WorkspaceGraph, Repo } from "./workspace-graph";
import sample from "./shop-example.json";
import "./services.css";

export function Services({
  graph: g,
  example = false,
  initialFlow = false,
  initialEvents = false,
}: {
  graph: WorkspaceGraph;
  example?: boolean;
  initialFlow?: boolean;
  initialEvents?: boolean;
}) {
  const { rows, consumers } = useMemo(() => serviceIndex(g), [g]);
  const [service, setService] = useState("");
  const [filter, setFilter] = useState("All operations");
  const [query, search] = useState("");
  const [page, turn] = useState(0);
  const [choice, pick] = useState<(typeof rows)[number]>();
  const visible = useMemo(
    () =>
      rows.filter(
        (row) =>
          (!service ||
            row.declared.some(
              (d) => d.spec.file + "@" + d.spec.repo.name === service,
            )) &&
          (filter === "All operations" || status(row) === filter) &&
          [
            row.name,
            row.repo.name,
            ...row.declared.flatMap((d) => [d.spec.title, d.op.operationId]),
          ]
            .join(" ")
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [rows, service, filter, query],
  );
  const batch = visible.slice(page * 30, page * 30 + 30);
  const row = choice && batch.includes(choice) ? choice : batch[0];
  const trace = useMemo(() => (row ? handlerEvidence(g, row) : null), [g, row]);
  function reset() {
    pick(undefined);
    turn(0);
  }
  function proof(repo: Repo, file: string, line: number) {
    if (example) {
      const source = (
        file === "index.js"
          ? sample.sources
          : file === "schema.prisma"
            ? sample.schemas
            : sample.documents
      ) as Record<string, string>;
      return (
        <code>{source[repo.packageName]?.split("\n")[line - 1]?.trim()}</code>
      );
    }
    return (
      <a
        target="_blank"
        rel="noreferrer"
        href={
          "https://github.com/" +
          repo.name +
          "/blob/" +
          repo.sha +
          "/" +
          file.split("/").map(encodeURIComponent).join("/") +
          "#L" +
          line
        }
      >
        {file}:{line} ↗
      </a>
    );
  }
  const [start, traceFrom] = useState<number | undefined>(() =>
    initialFlow
      ? g.nodes.find((n) => n.name === "POST /api/storefront/browseCatalog")?.id
      : undefined,
  );
  const [models, displayModels] = useState(false);
  const [events, showEvents] = useState(initialEvents);
  if (events)
    return <Events graph={g} proof={proof} back={() => showEvents(false)} />;
  if (start !== undefined)
    return (
      <Flow
        graph={g}
        initial={start}
        proof={proof}
        back={() => traceFrom(undefined)}
      />
    );
  if (models)
    return <Models graph={g} proof={proof} back={() => displayModels(false)} />;
  const flags = ["Paired", "Contract only", "Route only", "Ambiguous"];
  return (
    <div className="serviceView">
      <section>
        <div className="svcStats">
          {flags.map((f) => (
            <button
              key={f}
              aria-pressed={filter === f}
              onClick={() => {
                setFilter(filter === f ? "All operations" : f);
                reset();
              }}
            >
              <strong>{rows.filter((r) => status(r) === f).length}</strong>
              {f}
            </button>
          ))}
        </div>
        <div className="svcTools">
          <button onClick={() => showEvents(true)}>Events</button>
          <button onClick={() => displayModels(true)}>Data models</button>
          <button
            disabled={!g.nodes.length}
            onClick={() =>
              traceFrom(
                row?.routes[0] ??
                  g.nodes.find((n) => n.kind === "function")?.id ??
                  0,
              )
            }
          >
            Request flows
          </button>
          <input
            type="search"
            aria-label="Find API operation"
            value={query}
            placeholder="Find path, service or operation"
            onChange={(e) => {
              search(e.target.value);
              reset();
            }}
          />
          <select
            aria-label="API service"
            value={service}
            onChange={(e) => {
              setService(e.target.value);
              reset();
            }}
          >
            <option value="">All services · {g.specs.length} contracts</option>
            {g.specs.map((spec) => (
              <option
                key={spec.file + "@" + spec.repo.name}
                value={spec.file + "@" + spec.repo.name}
              >
                {spec.title || spec.file} · {spec.repo.name} / {spec.file}
              </option>
            ))}
          </select>
        </div>
        <div className="svcList">
          <small>
            {visible.length} OPERATIONS · {g.contractGaps} CONTRACT ITEMS
            SKIPPED · {g.partial} PARTIAL SCANS
          </small>
          {batch.map((r) => (
            <button
              key={rows.indexOf(r)}
              className="svcItem"
              aria-pressed={row === r}
              onClick={() => pick(r)}
            >
              <span className="svcVerb">{r.name.split(" ")[0]}</span>
              <span>
                <strong>{r.name.slice(r.name.indexOf(" ") + 1)}</strong>
                <small>
                  {r.repo.name} ·{" "}
                  {r.declared[0]?.op.operationId ||
                    r.declared[0]?.spec.title ||
                    (r.routes.length &&
                    g.nodes[r.routes[0]].file.endsWith(".py")
                      ? "Python"
                      : r.routes.length &&
                          g.nodes[r.routes[0]].file.endsWith(".java")
                        ? "Spring"
                        : r.routes.length &&
                            g.nodes[r.routes[0]].file.endsWith(".go")
                          ? "Go"
                          : r.routes.length &&
                              g.nodes[r.routes[0]].file.endsWith(".cs")
                            ? "ASP.NET"
                            : "Express")}
                </small>
              </span>
              <span className={status(r) === "Paired" ? "svcGood" : "svcWarn"}>
                {status(r)}
              </span>
              <span>{consumers(r).length} sites</span>
            </button>
          ))}
          {!batch.length && (
            <p>
              No supported operations match this scope. Try another filter or
              inspect scan coverage.
            </p>
          )}
        </div>
        {visible.length > 30 && (
          <div className="svcPager">
            <button disabled={!page} onClick={() => turn(page - 1)}>
              Previous
            </button>{" "}
            {page + 1} / {Math.ceil(visible.length / 30)}{" "}
            <button
              disabled={(page + 1) * 30 >= visible.length}
              onClick={() => turn(page + 1)}
            >
              Next
            </button>
          </div>
        )}
      </section>
      <aside aria-label="Operation evidence" key={row ? rows.indexOf(row) : -1}>
        {row && trace ? (
          <>
            <small>OPERATION EVIDENCE</small>
            <h2>{row.declared[0]?.spec.title || row.repo.name}</h2>
            <strong>{row.name}</strong>
            {row.routes.length === 1 && status(row) !== "Ambiguous" && (
              <div>
                <button onClick={() => traceFrom(row.routes[0])}>
                  Trace this route
                </button>
              </div>
            )}
            <p className="svcWarn">
              {status(row) === "Ambiguous"
                ? "Multiple declarations or registrations. Links withheld."
                : "Static candidates only. Runtime routing and data flow remain unverified."}
            </p>
            {row.declared.slice(0, 6).map(({ spec, op }, i) => (
              <div className="svcProof" key={i}>
                <small>
                  OPENAPI {spec.version} · {spec.file}:{op.line}
                </small>
                {proof(spec.repo, spec.file, op.line)}
              </div>
            ))}
            {row.routes.slice(0, 6).map((id) => {
              const n = g.nodes[id];
              return (
                <div className="svcProof" key={id}>
                  <small>
                    ROUTE · {n.file}:{n.line}
                  </small>
                  {proof(n.repo, n.file, n.line)}
                </div>
              );
            })}
            <h3>Handlers · {trace.handlers.length}</h3>
            {trace.handlers.slice(0, 10).map((id, i) => {
              const n = g.nodes[id];
              return (
                <div key={i}>
                  {n.name}
                  {proof(n.repo, n.file, n.line)}
                </div>
              );
            })}
            <h3>Possible consumers · {consumers(row).length}</h3>
            {consumers(row)
              .slice(0, 20)
              .map((e, i) => {
                const n = g.nodes[e.from];
                return (
                  <div key={i}>
                    <strong>{n.repo.name}</strong>
                    {proof(n.repo, n.file, e.line)}
                  </div>
                );
              })}
            <h3>Prisma access · {trace.sites.length}</h3>
            {trace.limited && <p>Traversal limit reached.</p>}
            {trace.sites.slice(0, 20).map((d, i) => {
              const n = g.nodes[d.caller];
              return (
                <div className="svcProof" key={i}>
                  <small>
                    {d.action.toUpperCase()} · {d.model}.{d.method}
                  </small>
                  <p>{d.path.map((id) => g.nodes[id].name).join(" → ")}</p>
                  {proof(n.repo, n.file, d.line)}
                </div>
              );
            })}
          </>
        ) : (
          <p>Choose an operation to inspect the source evidence.</p>
        )}
      </aside>
    </div>
  );
}
