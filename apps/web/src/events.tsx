import { useState, type ReactNode } from "react";
import { Flow } from "./flow";
import type { WorkspaceGraph, Repo } from "./workspace-graph";
import "./events.css";

export function Events({
  graph: g,
  proof,
  back,
}: {
  graph: WorkspaceGraph;
  proof: (repo: Repo, file: string, line: number) => ReactNode;
  back: () => void;
}) {
  const { groups, skipped } = g.events;
  const [term, search] = useState("");
  const [filter, scope] = useState("All");
  const [choice, choose] = useState<(typeof groups)[number]>();
  const [origin, trace] = useState<number>();
  const [limit, more] = useState(100);
  if (origin !== undefined)
    return (
      <Flow
        graph={g}
        proof={proof}
        initial={origin}
        back={() => trace(undefined)}
        backLabel="Back to events"
      />
    );
  const rows = groups
    .filter(
      (r) =>
        (filter === "All" || filter === r.broker) &&
        [
          r.channel,
          ...r.publishers.map((p) => g.nodes[p.caller].repo.name),
          ...r.subscriptions.map((p) => g.nodes[p.caller].repo.name),
        ]
          .join(" ")
          .toLowerCase()
          .includes(term.toLowerCase().trim()),
    )
    .sort(
      (a, b) =>
        a.broker.localeCompare(b.broker) || a.channel.localeCompare(b.channel),
    );
  const row = choice && rows.includes(choice) ? choice : rows[0];
  function reset() {
    choose(undefined);
    more(100);
  }
  return (
    <div className="flowView eventView">
      <section>
        <div className="flowHead">
          <h2>Events</h2>
          <button onClick={back}>All services</button>
        </div>
        <input
          type="search"
          aria-label="Find event channel"
          placeholder="Channel or repository"
          value={term}
          onChange={(e) => {
            search(e.target.value);
            reset();
          }}
        />
        <div className="eventFilters">
          {["All", "Kafka", "RabbitMQ"].map((f) => (
            <button
              key={f}
              aria-pressed={filter === f}
              onClick={() => {
                scope(f);
                reset();
              }}
            >
              {f}
            </button>
          ))}
        </div>
        <small>
          {rows.length} channels · {skipped} skipped sites · {g.partial} partial
          scans
        </small>
        <div className="flowList">
          {rows.slice(0, limit).map((r) => (
            <button
              key={r.broker + "/" + r.channel}
              aria-pressed={row === r}
              onClick={() => choose(r)}
            >
              <b>{r.broker}</b>
              <span>
                {r.channel}
                <small>
                  {r.publishers.length} publishing · {r.subscriptions.length}{" "}
                  listening
                </small>
              </span>
            </button>
          ))}
          {rows.length > limit && (
            <button onClick={() => more(limit + 100)}>More</button>
          )}
          {!rows.length && (
            <p>No supported event channels found in this scope.</p>
          )}
        </div>
      </section>
      <aside aria-label="Event evidence" key={row?.broker + "/" + row?.channel}>
        {row && (
          <>
            <small>
              {row.broker === "Kafka" ? "KAFKA TOPIC" : "RABBITMQ QUEUE"}
            </small>
            <h2>{row.channel}</h2>
            <p className="svcWarn">
              Matched by name only. Broker, environment and message delivery are
              unverified.
            </p>
            <h3>Publishers · {row.publishers.length}</h3>
            {!row.publishers.length && <p>No publisher detected.</p>}
            {row.publishers.map((p, i) => {
              const n = g.nodes[p.caller];
              return (
                <div className="svcProof" key={i}>
                  <small>
                    {n.repo.name} · {n.file}:{p.line}
                  </small>
                  <button onClick={() => trace(n.id)}>Trace {n.name}</button>
                  {proof(n.repo, n.file, p.line)}
                </div>
              );
            })}
            <h3>Subscriptions · {row.subscriptions.length}</h3>
            {!row.subscriptions.length && <p>No subscription detected.</p>}
            {row.subscriptions.map((s, i) => {
              const n = g.nodes[s.caller],
                target = s.target === undefined ? null : g.nodes[s.target];
              return (
                <div className="svcProof" key={i}>
                  <small>
                    {n.repo.name} · {n.file}:{s.line}
                  </small>
                  {proof(n.repo, n.file, s.line)}
                  {s.runLine && proof(n.repo, n.file, s.runLine)}
                  {target ? (
                    <>
                      <button onClick={() => trace(target.id)}>
                        Trace {target.name}
                      </button>
                      {target.line !== s.line &&
                        target.line !== s.runLine &&
                        proof(target.repo, target.file, target.line)}
                    </>
                  ) : (
                    <p>Unresolved consumer handler</p>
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
