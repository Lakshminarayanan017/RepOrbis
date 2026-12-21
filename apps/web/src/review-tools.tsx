import { useMemo, useState } from "react";
import type { WorkspaceGraph, Repo } from "./workspace-graph";
import { compare, surfaces, affected, url, type Proof } from "./revisions";
import { answer } from "./answers";
import "./review-tools.css";

function count(n: number, label: string, many = label + "s") {
  return n + " " + (n === 1 ? label : many);
}
export type Revision = {
  before: WorkspaceGraph;
  from: Repo[];
  to: Repo[];
  hits: number;
  reused: number;
  changed: string[];
};
function Cite({ p, example }: { p: Proof; example?: boolean }) {
  const label =
    p.repo.name +
    " · " +
    p.file +
    "#L" +
    p.line +
    " · " +
    p.repo.sha.slice(0, 8);
  return example ? (
    <span>{label}</span>
  ) : (
    <a target="_blank" rel="noreferrer" href={url(p)}>
      {label}
    </a>
  );
}
function Coverage({ g }: { g: WorkspaceGraph }) {
  return (
    <p>
      Static evidence only. {g.partial} partial scans ·{" "}
      {count(g.unresolved, "unresolved call")} ·{" "}
      {g.contractGaps + g.schemaGaps + g.events.skipped} contract, schema or
      event gaps. Review all candidates before acting.
    </p>
  );
}
export function Changes({
  g,
  revision,
  example,
}: {
  g: WorkspaceGraph;
  revision?: Revision;
  example?: boolean;
}) {
  const [preview, mode] = useState(!revision),
    [query, filter] = useState(""),
    [key, pick] = useState("");
  const base = preview ? g : revision!.before;
  const list = useMemo(
    () =>
      preview
        ? [...surfaces(g).values()].map((item) => ({
            item,
            reason: "Preview removal",
            now: undefined,
          }))
        : compare(base, g),
    [g, base, preview],
  );
  const rows = list.filter((r) =>
    (r.item.kind + " " + r.item.name + " " + r.item.repo.name)
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const row = rows.find((r) => r.item.key === key) ?? rows[0];
  const impact = useMemo(() => row && affected(base, row.item), [base, row]);
  return (
    <section className="reviewTools" aria-label="Breaking change impact">
      <div className="reviewContent">
        <h2>Breaking changes</h2>
        {revision && (
          <>
            <p>
              {count(
                revision.changed.length,
                "updated repository",
                "updated repositories",
              )}{" "}
              · {count(revision.hits, "cached graph")} ·{" "}
              {count(revision.reused, "reused blob")}
            </p>
            <details>
              <summary>Compared revisions</summary>
              {revision.from.map((r, i) => (
                <p key={r.name}>
                  {r.name} · {r.sha} → {revision.to[i].sha}
                </p>
              ))}
            </details>
            <button
              aria-pressed={!preview}
              onClick={() => {
                mode(false);
                filter("");
                pick("");
              }}
            >
              Last sync
            </button>{" "}
            <button
              aria-pressed={preview}
              onClick={() => {
                mode(true);
                filter("");
                pick("");
              }}
            >
              Preview removal
            </button>
          </>
        )}
        <p>
          {preview
            ? "Choose a definition to simulate removal. No files will change."
            : "Possible removals and changes since the last sync. Missing evidence may reflect scan gaps. Callers come from the previous revision."}
        </p>
        <Coverage g={g} />
        {!preview && (
          <details>
            <summary>Earlier coverage</summary>
            <Coverage g={base} />
          </details>
        )}
        <input
          aria-label="Filter definitions"
          placeholder="Filter by repository, type or name"
          value={query}
          onChange={(e) => {
            filter(e.target.value);
            pick("");
          }}
        />
        <p>
          {count(rows.length, "matching definition")}{" "}
          {rows.length > 200 ? " · showing the first 200" : ""}
        </p>
        {row && impact ? (
          <>
            <select
              aria-label="Definition to review"
              value={row.item.key}
              onChange={(e) => pick(e.target.value)}
            >
              {rows.slice(0, 200).map(({ item }) => (
                <option key={item.key} value={item.key}>
                  {item.kind} · {item.name} · {item.repo.name}
                </option>
              ))}
            </select>
            <article>
              <strong>
                {row.reason} · {row.item.name} {row.item.shape}
              </strong>
              <Cite p={row.item} example={example} />
              {row.now && (
                <>
                  <strong>Current definition · {row.now.shape}</strong>
                  <Cite p={row.now} example={example} />
                </>
              )}
            </article>
            {row.item.kind === "Prisma field" && (
              <p>Model access only. Field usage is unverified.</p>
            )}
            {row.item.ambiguous || row.now?.ambiguous ? (
              <p>Conflicting definitions. Impact withheld.</p>
            ) : (
              <>
                <h3>
                  {count(impact.results.length, "possible dependent site")}{" "}
                  {impact.limited ? " · traversal limited" : ""}
                </h3>
                {impact.results.map((r) => (
                  <article key={r.id}>
                    <strong>
                      {base.nodes[r.id].name}{" "}
                      {r.via !== undefined
                        ? "→ " + base.nodes[r.via].name
                        : "· related site"}
                    </strong>
                    <Cite
                      p={{ ...base.nodes[r.id], line: r.line }}
                      example={example}
                    />
                  </article>
                ))}
              </>
            )}
          </>
        ) : (
          <p>
            No matching changes or definitions detected. This does not establish
            compatibility.
          </p>
        )}
      </div>
    </section>
  );
}
export function Ask({ g, example }: { g: WorkspaceGraph; example?: boolean }) {
  const [filter, search] = useState(""),
    [choice, pick] = useState(-1),
    [q, edit] = useState("Who calls this?"),
    [submitted, ask] = useState("");
  const nodes = useMemo(
    () =>
      g.nodes
        .filter(
          (n) =>
            ["function", "method", "route", "callback"].includes(n.kind) &&
            (n.name + " " + n.repo.name + " " + n.file)
              .toLowerCase()
              .includes(filter.toLowerCase()),
        )
        .slice(0, 150),
    [g, filter],
  );
  const id = nodes.find((n) => n.id === choice)?.id ?? nodes[0]?.id;
  const result = useMemo(
    () =>
      submitted && id !== undefined ? answer(g, id, submitted) : undefined,
    [g, id, submitted],
  );
  return (
    <section className="reviewTools" aria-label="Ask RepOrbis">
      <div className="reviewContent">
        <h2>Ask RepOrbis</h2>
        <p>
          Local question classifier · answers use this graph only. Questions
          stay in this browser.
        </p>
        <input
          aria-label="Find a symbol"
          value={filter}
          onChange={(e) => {
            search(e.target.value);
            pick(-1);
            ask("");
          }}
          placeholder="Find a symbol or repository"
        />
        {nodes.length ? (
          <>
            <select
              aria-label="Question target"
              value={id}
              onChange={(e) => {
                pick(Number(e.target.value));
                ask("");
              }}
            >
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name} · {n.repo.name} · {n.file}#{n.line}
                </option>
              ))}
            </select>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                ask(q.trim());
              }}
            >
              <input
                maxLength={300}
                value={q}
                aria-label="Question"
                onChange={(e) => {
                  edit(e.target.value);
                  ask("");
                }}
              />
              <button disabled={!q.trim()}>Ask</button>
            </form>
            {[
              "Who calls this?",
              "What does it call?",
              "What breaks if removed?",
              "Which database tables are accessed?",
            ].map((x) => (
              <button
                key={x}
                onClick={() => {
                  edit(x);
                  ask(x);
                }}
              >
                {x}
              </button>
            ))}
          </>
        ) : (
          <p>No matching symbol.</p>
        )}
        <Coverage g={g} />
        <div aria-live="polite">
          {result && (
            <>
              <h3>
                {result.intent ?? "Question not recognized"} ·{" "}
                {count(result.claims.length, "cited result")}
              </h3>
              <p>
                {result.reason} {result.limited ? "Results limited." : ""}
              </p>
              {result.claims.map((c, i) => (
                <article key={i}>
                  <strong>{c.text}</strong>
                  {c.proof.map((p, j) => (
                    <Cite key={j} p={p} example={example} />
                  ))}
                </article>
              ))}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
