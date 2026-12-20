import React, { useState, useEffect, useRef } from "react";
import { Account } from "./account";
import { createRoot } from "react-dom/client";
import "@fontsource/space-grotesk/latin-400.css";
import "@fontsource/space-grotesk/latin-600.css";
import "@fontsource/rajdhani/latin-700.css";
import "./style.css";
import type { Entity, Evidence } from "../../worker/index.ts";
type Step = {
  source: string;
  target: string;
  relation: string;
  basis: string;
  evidence: string[];
};
type Result = {
  coverage: string;
  reasons: string[];
  reachedCrossings: number;
  findings: { path: Step[]; consumer: string }[];
  ambiguousEvidence?: string[];
};
type Data = {
  generation: string;
  nodes: Entity[];
  target: Entity;
  page: Result;
  proof: Evidence[];
  unresolved: { name: string; line: number; evidence: string }[];
};
const token =
  document.querySelector<HTMLMetaElement>("meta[name=demo]")!.content;
const modes = {
  baseline: "Pinned source",
  edited: "Typed read removed",
  unbound: "Package unbound",
};
export function Brand() {
  return (
    <div className="brand">
      <svg
        width="43"
        height="44"
        viewBox="0 0 48 48"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M4 5 15 10 24 7 33 10 44 5 41 25 30 40 24 44 18 40 7 25Z M5 7 14 20 18 14 24 18 30 14 34 20 43 7M14 20 21 31 18 40 M34 20 27 31 30 40M21 31 24 34 27 31M24 34V42" />
        <path
          fill="white"
          stroke="none"
          d="M9 19 18 24 19 27 12 25ZM39 19 30 24 29 27 36 25Z"
        />
      </svg>
      REP<span>ORBIS</span>
    </div>
  );
}
function App() {
  const [mode, setMode] = useState("baseline"),
    [query, setQuery] = useState("Payment.amount_cents"),
    [data, set] = useState<Data>(),
    [matches, choose] = useState<Entity[]>([]),
    [status, message] = useState(""),
    [table, toggle] = useState(false),
    [active, select] = useState(""),
    [focused, focus] = useState(0);
  const pending = useRef<AbortController | null>(null);
  async function load(
    workspace: string,
    q: string,
    selected?: string,
    initial = false,
  ) {
    pending.current?.abort();
    const ctl = new AbortController();
    pending.current = ctl;
    set(undefined);
    choose([]);
    message("Reading pinned evidence…");
    focus(0);
    async function get(path: string, body?: object) {
      const r = await fetch("/v1/workspaces/" + workspace + "/" + path, {
        method: body ? "POST" : "GET",
        signal: ctl.signal,
        headers: {
          authorization: "Bearer " + token,
          ...(body ? { "content-type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!r.ok)
        throw Error("Access or snapshot unavailable. Retry the investigation.");
      return r.json();
    }
    try {
      const { generation, freshness } = await get("generations/current");
      const base = "generations/" + generation + "/";
      const { matches } = await get(
        base + "symbols?name=" + encodeURIComponent(q.trim()),
      );
      const target = matches.find((n: Entity) =>
        selected
          ? n.id === selected
          : initial
            ? n.repository === "payments"
            : matches.length === 1,
      );
      if (!target) {
        choose(matches);
        message(
          matches.length
            ? "Select a repository to investigate"
            : "No matching field in this scope.",
        );
        return;
      }
      const page: Result = await get("impact", {
        generation,
        target: target.id,
        environment: "prod",
        maxCrossings: 3,
        pageSize: 25,
      });
      const { nodes, unresolved } = await get(base + "labels");
      const ids = [
        ...new Set([
          target.evidence,
          ...page.findings.flatMap((f) => f.path.flatMap((e) => e.evidence)),
          ...(page.ambiguousEvidence ?? []),
        ]),
      ];
      const proof: Evidence[] = await Promise.all(
        ids.map((id) => get(base + "evidence/" + id)),
      );
      if (!ctl.signal.aborted) {
        setStale(freshness === "stale" || page.reasons.includes("stale"));
        set({ generation, page, target, nodes, proof, unresolved });
        select(target.evidence);
        message("");
      }
    } catch {
      if (!ctl.signal.aborted) {
        set(undefined);
        message("Investigation unavailable. Check access and retry.");
      }
    }
  }
  useEffect(() => {
    load(mode, query, undefined, true);
    return () => pending.current?.abort();
  }, [mode]);
  useEffect(() => {
    if (!data) return;
    const controller = new AbortController();
    async function verify() {
      try {
        const response = await fetch(
          "/v1/workspaces/" + mode + "/generations/current",
          {
            headers: { authorization: "Bearer " + token },
            signal: controller.signal,
          },
        );
        if (!response.ok) throw Error();
        const current = await response.json();
        if (current.generation !== data!.generation) throw Error();
        if (!controller.signal.aborted)
          setStale(
            current.freshness === "stale" ||
              data!.page.reasons.includes("stale"),
          );
      } catch {
        if (!controller.signal.aborted) {
          set(undefined);
          message("Scope changed or access unavailable. Investigate again.");
        }
      }
    }
    const timer = setInterval(verify, 15000);
    window.addEventListener("focus", verify);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("focus", verify);
    };
  }, [data, mode]);
  const p = data?.page;
  const [stale, setStale] = useState(false);
  const path = p?.findings[0]?.path ?? [];
  const node = (id: string) => data!.nodes.find((n) => n.id === id)!;
  const chain = data
    ? [...path.map((e) => node(e.source)), node(data.target.id)]
    : [];
  const proof = data?.proof.find((e) => e.id === active);
  function inspect(id: string, line = 0) {
    select(id);
    focus(line);
  }
  return (
    <>
      <header>
        <Brand />
        <div className="divider" /> <strong>Impact explorer</strong>
        <span className="spacer" />
        <span className="demo">Synthetic workspace</span>
        <a href="/account">Account</a>
        <div className="avatar">SO</div>
      </header>
      <main>
        <div className="context">
          <b>SHOP</b> / <span>prod</span> / <span>3 crossings</span>
          <span className="spacer" />
          <label>
            Snapshot{" "}
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              {Object.entries(modes).map(([key, v]) => (
                <option key={key} value={key}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            load(mode, query);
          }}
        >
          <label htmlFor="q">Find field</label>
          <input
            id="q"
            required
            maxLength={256}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button className="primary">Investigate ↗</button>
        </form>
        {status && (
          <section role="status">
            {status}
            <div className="tabs">
              {matches.map((n) => (
                <button key={n.id} onClick={() => load(mode, query, n.id)}>
                  {n.repository} / {n.label}
                </button>
              ))}
            </div>
          </section>
        )}
        {data && p && (
          <>
            {stale && (
              <p role="status" className="badge">
                Showing the last published snapshot. Refresh is pending or
                incomplete. Run the investigation again to check for updates.
              </p>
            )}
            <div className="heading">
              <div>
                <small>
                  {data.target.repository} · {data.proof[0].commit.slice(0, 9)}
                </small>
                <h1>{data.target.label}</h1>
              </div>
              <span className="badge">◇ &nbsp; Review needed</span>
            </div>
            <div className="metric">
              {[
                ["Confirmed consumers", p.findings.length],
                ["Coverage", stale ? "partial" : p.coverage],
                ["Crossings reached", p.reachedCrossings + " / 3"],
                ["Deployment", "Unknown"],
              ].map(([label, value]) => (
                <div key={label}>
                  <small>{label}</small>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
            <section className="canvas">
              <div className="bar">
                <h2>Dependency path</h2>
                <div className="tabs">
                  {["Graph", "Findings"].map((t, i) => (
                    <button
                      key={t}
                      aria-pressed={table === !!i}
                      onClick={() => toggle(!!i)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              {!path.length && (
                <p>
                  No confirmed consumer in this snapshot. Review remaining
                  uncertainty.
                </p>
              )}
              {!table ? (
                <div className="graph">
                  {chain.map((n, i) => (
                    <React.Fragment key={n.id}>
                      {i > 0 && (
                        <div className="link">
                          {path[i - 1].relation.replace("_", " ").toLowerCase()}
                          <i />
                        </div>
                      )}
                      <button
                        className={"node " + (n.field ? "field" : "")}
                        onClick={() => inspect(n.evidence, n.line)}
                      >
                        <small>
                          {n.repository} / {n.field ? "field" : "function"}
                        </small>
                        <b>{n.label}</b>
                      </button>
                    </React.Fragment>
                  ))}
                </div>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Source</th>
                      <th>Relation</th>
                      <th>Target</th>
                      <th>Basis</th>
                    </tr>
                  </thead>
                  <tbody>
                    {path.map((e) => (
                      <tr key={e.source}>
                        <td>
                          <button
                            onClick={() =>
                              inspect(e.evidence[0], node(e.source).line)
                            }
                          >
                            {node(e.source).label}
                          </button>
                        </td>
                        <td>{e.relation}</td>
                        <td>{node(e.target).label}</td>
                        <td>{e.basis}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <div className="foot">
                {data.unresolved
                  .filter(
                    (site) =>
                      p.ambiguousEvidence?.includes(site.evidence) &&
                      data.target.label.endsWith("." + site.name),
                  )
                  .map((site) => (
                    <button
                      key={site.evidence + site.line}
                      onClick={() => inspect(site.evidence, site.line)}
                    >
                      ◇ &nbsp; Unresolved reference in{" "}
                      {data.proof.find((e) => e.id === site.evidence)?.path} · L
                      {site.line} ↗
                    </button>
                  ))}
                {p.reasons.includes("unsupported") && (
                  <span>Incomplete type information</span>
                )}
                <span className="spacer" />
                Generation {data.generation.slice(0, 9)}
              </div>
            </section>
            {proof && (
              <section className="source">
                <div className="bar">
                  <h2>Source evidence</h2>
                  <div className="tabs">
                    {data.proof.map((e) => (
                      <button
                        key={e.id}
                        aria-pressed={e.id === active}
                        onClick={() => inspect(e.id)}
                      >
                        {e.path}
                      </button>
                    ))}
                  </div>
                </div>
                <small>
                  {proof.repository} · {proof.commit} · L{proof.firstLine}–
                  {proof.lastLine}
                </small>
                <pre>
                  {proof.excerpt.split("\n").map((l, i) => (
                    <div
                      key={i}
                      className={focused === i + 1 ? "highlight" : ""}
                    >
                      <span>{i + 1}</span>
                      {l}
                    </div>
                  ))}
                </pre>
              </section>
            )}
            <p>
              Assessment covers your authorized scope. Organization-wide
              approval requires the release owner.
            </p>
          </>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  location.pathname === "/account" ? <Account brand={<Brand />} /> : <App />,
);
