import { useState } from "react";
import { RepoGraph } from "./graph";
import { WorkspaceExample } from "./workspace";
import type { Review } from "./topology";
export function PublicAnalysis({ selected }: { selected: string[] }) {
  const [opened, open] = useState(false);
  const [example, showExample] = useState(
    [
      "#workspace-example",
      "#network-example",
      "#services-example",
      "#flow-example",
      "#events-example",
    ].includes(location.hash),
  );
  const [urls, edit] = useState(""),
    [analysis, show] = useState<Review>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const inputs = [
    ...new Set([
      ...selected.map((name) => "https://github.com/" + name),
      ...urls.trim().split(/\s+/).filter(Boolean),
    ]),
  ];
  async function run() {
    setBusy(true);
    show(undefined);
    setError("");
    try {
      const response = await fetch("/account/public-analysis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ urls: inputs }),
      });
      if (!response.ok) {
        setError(
          response.status === 400
            ? "Use distinct GitHub repository URLs without branches or query strings."
            : "GitHub is busy or a request limit was reached. Try again later.",
        );
        return;
      }
      show(await response.json());
      open(true);
    } catch {
      setError("Unable to reach RepOrbis.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="public">
      <small>PUBLIC GITHUB · READ ONLY</small>
      <h2>Explore public repositories</h2>
      <p>
        No sign-in or installation required. Analyze your checked repositories
        or paste public GitHub URLs, one per line. Maximum 12 total.
      </p>
      <textarea
        aria-label="Public repository URLs"
        placeholder="https://github.com/owner/repository"
        value={urls}
        onChange={(e) => edit(e.target.value)}
        rows={3}
      />
      <button
        className="primary"
        disabled={busy || inputs.length < 1 || inputs.length > 12}
        onClick={run}
      >
        {busy
          ? "Reading manifests…"
          : "Analyze public repos (" + inputs.length + ")"}
      </button>
      <button onClick={() => showExample(true)}>
        Explore workspace example
      </button>
      {example && (
        <WorkspaceExample
          close={() => {
            showExample(false);
            if (
              [
                "#workspace-example",
                "#network-example",
                "#services-example",
                "#flow-example",
                "#events-example",
              ].includes(location.hash)
            )
              history.replaceState(
                null,
                "",
                location.pathname + location.search,
              );
          }}
        />
      )}
      {error && <p role="alert">{error}</p>}
      {analysis && opened && (
        <RepoGraph update={show} data={analysis} close={() => open(false)} />
      )}
      {analysis && (
        <div aria-live="polite">
          <h2>Package relationships</h2>
          <button onClick={() => open(true)}>Open repository graph</button>
          <p>
            Matches use root package names. They do not verify runtime usage or
            installed versions.
          </p>
          {analysis.edges.map((e) => (
            <div key={e.from + ":" + e.to} className="route">
              <strong>{e.from}</strong> → <strong>{e.to}</strong>
              <small>
                {e.pkg} ·{" "}
                {e.ambiguous ? "Multiple possible providers" : "Candidate"}
              </small>
            </div>
          ))}
          {!analysis.edges.length && (
            <p>No matching root dependencies across these repositories.</p>
          )}
          <h2>Last analysis</h2>
          {analysis.results.map((r) => (
            <details key={r.name}>
              <summary>
                {r.name} · {r.language || "Unknown"}
              </summary>
              <p>{r.status}</p>
              {r.sha && (
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={"https://github.com/" + r.name + "/tree/" + r.sha}
                >
                  View commit {r.sha.slice(0, 10)} ↗
                </a>
              )}
              {r.packageName && <p>Package · {r.packageName}</p>}
              {r.dependencies.length > 0 && (
                <>
                  <small>RUNTIME DEPENDENCIES · {r.dependencies.length}</small>
                  <p>{r.dependencies.join(" · ")}</p>
                </>
              )}
            </details>
          ))}
        </div>
      )}
    </section>
  );
}
