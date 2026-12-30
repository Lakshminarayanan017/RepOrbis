import { useEffect, useState } from "react";
import type { projects } from "../../worker/projects";
import type { inventory } from "../../api/discovery";
import "./files.css";

type Outline = {
  limited: boolean;
  symbols: { line: number; kind: string; name: string }[];
  imports: { line: number; specifier: string; candidates: string[] }[];
};
type Tree = ReturnType<typeof inventory> & {
  layout?: ReturnType<typeof projects>;
  recovery?: string;
  skippedDirs?: number;
};
export function Files({ name, sha }: { name: string; sha: string }) {
  const [tree, setTree] = useState<Tree>();
  const [query, search] = useState("");
  const [page, setPage] = useState(0);
  const [path, choose] = useState("");
  const [attempt, retry] = useState(0);
  const [outline, show] = useState<Outline>();
  const [error, fail] = useState("");
  const [folder, focusRoot] = useState("");
  const [markers, onlyMarkers] = useState(false);
  const file = tree?.files.find((f) => f.path === path);
  const readable = file?.readable;
  useEffect(() => {
    if (!sha || readable === false || (!path && tree)) return;
    const controller = new AbortController();
    async function load() {
      try {
        const r = await fetch("/account/discovery", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url: "https://github.com/" + name,
            sha,
            path: path || undefined,
          }),
          signal: controller.signal,
        });
        if (!r.ok)
          throw Error(
            r.status === 429
              ? "A scan is running or GitHub is rate limiting requests. Retry later."
              : r.status === 413
                ? "This repository exceeds the tree size limit."
                : r.status === 422
                  ? "Cannot parse this file safely."
                  : "Public access or this revision is unavailable.",
          );
        const result = await r.json();
        if (
          result.name !== name ||
          result.sha !== sha ||
          result.path !== (path || undefined)
        )
          throw Error("Unexpected revision.");
        if (!controller.signal.aborted) {
          if (path) show(result);
          else setTree(result);
        }
      } catch (e) {
        if (!controller.signal.aborted)
          fail(e instanceof Error ? e.message : "Scan failed.");
      }
    }
    void load();
    return () => controller.abort();
  }, [name, sha, attempt, path, readable, tree]);
  const select = (p: string) => {
    if (path !== p) {
      fail("");
      show(undefined);
      choose(p);
    }
  };
  if (!sha) return <p>No public revision available.</p>;
  const files = tree?.files ?? [];
  const matching = files.filter(
    (f) =>
      (!folder || f.path.startsWith(folder + "/")) &&
      (!markers || f.marker) &&
      f.path.toLowerCase().includes(query.toLowerCase()),
  );
  const counts = new Map<string, number>();
  for (const f of files)
    counts.set(f.language, (counts.get(f.language) ?? 0) + 1);
  const url =
    "https://github.com/" +
    name +
    "/blob/" +
    sha +
    "/" +
    path.split("/").map(encodeURIComponent).join("/");
  const line = (number: number) => (
    <a href={url + "#L" + number} target="_blank" rel="noreferrer">
      L{number}
    </a>
  );
  return (
    <section className="filesView">
      <div className="filePane">
        <small>PUBLIC SNAPSHOT · {sha.slice(0, 10)}</small>
        <h2>{name}</h2>
        {tree && (
          <>
            <p>
              {files.length} files listed ·{" "}
              {files.filter((f) => f.readable).length} available for inspection
            </p>
            {(tree.truncated || tree.skipped.limit > 0) && (
              <p className="partial">
                Partial tree ·{" "}
                {tree.truncated ? "GitHub truncated the listing. " : ""}
                {tree.skipped.limit > 0 &&
                  tree.skipped.limit + " over the file limit."}
              </p>
            )}
            <p>
              {tree.skipped.excluded} excluded · {tree.skipped.unsafe}{" "}
              unsupported entries
            </p>
            {tree.recovery === "recovered" && (
              <p>
                Recovered the listing from pinned subtrees.{" "}
                {tree.skippedDirs ?? 0} directories pruned.
              </p>
            )}
            {tree.layout && (
              <details className="projectRoots">
                <summary>Project roots ({tree.layout.roots.length})</summary>
                <p>
                  {tree.layout.roots.filter((r) => r.memberships.length).length}{" "}
                  declared workspace members. Other roots are marker matches.
                </p>
                {tree.layout.gaps.length + tree.layout.skipped > 0 && (
                  <p className="partial">
                    {tree.layout.gaps.length + tree.layout.skipped} manifests
                    unavailable, unsupported or over budget.
                  </p>
                )}
                {tree.layout.gaps.slice(0, 10).map((p) => (
                  <small key={p}>{p}</small>
                ))}
                {tree.layout.roots.slice(0, 200).map((r) => (
                  <button
                    type="button"
                    key={r.path}
                    className="chain"
                    onClick={() => {
                      focusRoot(r.path === "." ? "" : r.path);
                      setPage(0);
                      onlyMarkers(false);
                      search("");
                      select("");
                    }}
                  >
                    {r.name || r.path}
                    <small>
                      {r.path} / {r.markers.join(", ")}
                    </small>
                    {!!r.frameworks.length && (
                      <small>Detected {r.frameworks.join(", ")}</small>
                    )}
                    {r.memberships.map((m) => (
                      <small key={m}>Member of {m}</small>
                    ))}
                  </button>
                ))}
                {tree.layout.roots.length > 200 && (
                  <p>
                    Showing the first 200 roots. Search files for other markers.
                  </p>
                )}
              </details>
            )}
            {folder && (
              <button
                onClick={() => {
                  focusRoot("");
                  setPage(0);
                }}
              >
                Clear folder filter ({folder})
              </button>
            )}
            {(tree.symlinks > 0 ||
              tree.submodules > 0 ||
              tree.policyExcluded > 0) && (
              <small>
                {tree.symlinks} symbolic links / {tree.submodules} submodules /{" "}
                {tree.policyExcluded} excluded by policy
              </small>
            )}
            <input
              aria-label="Find file"
              type="search"
              placeholder="Search file paths"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                setPage(0);
              }}
            />
            <button
              aria-pressed={markers}
              onClick={() => {
                onlyMarkers(!markers);
                setPage(0);
              }}
            >
              Project markers ({files.filter((f) => f.marker).length})
            </button>
            <p>{matching.length} matching files</p>
            {matching.slice(page * 40, page * 40 + 40).map((f) => (
              <button
                className="chain"
                key={f.path}
                aria-pressed={path === f.path}
                onClick={() => select(f.path)}
              >
                {f.path}
                <small>
                  {f.marker || f.language} · {f.size.toLocaleString()} B
                </small>
              </button>
            ))}
            {page > 0 && (
              <button onClick={() => setPage(page - 1)}>Previous</button>
            )}
            {matching.length > (page + 1) * 40 && (
              <button onClick={() => setPage(page + 1)}>Next</button>
            )}
          </>
        )}
      </div>
      <div className="filePane" aria-live="polite">
        {error ? (
          <p role="alert">
            {error}{" "}
            <button
              onClick={() => {
                fail("");
                retry(attempt + 1);
              }}
            >
              Retry
            </button>
          </p>
        ) : !tree ? (
          <p>Checking public access and reading the pinned tree…</p>
        ) : !file ? (
          <>
            <small>REPOSITORY OVERVIEW</small>
            <h2>Languages by file count</h2>
            {[...counts]
              .sort((a, b) => b[1] - a[1])
              .map(([lang, n]) => (
                <p key={lang}>
                  {lang} · {n}
                  <progress value={n} max={files.length} />
                </p>
              ))}
            <p>
              Select a Go, C#, Java, Python, JavaScript or TypeScript file up to
              64 KiB to read its declarations and static imports. Project
              markers suggest package roots and tooling from filenames. Each
              inspection uses anonymous GitHub requests.
            </p>
          </>
        ) : (
          <>
            <button onClick={() => select("")}>← Overview</button>
            <h2>{file.path}</h2>
            <a href={url} target="_blank" rel="noreferrer">
              Open pinned file ↗
            </a>
            {!file.readable ? (
              <p>
                Metadata only. Inspection supports Go, C#, Java, Python, JS and
                TS files up to 64 KiB.
              </p>
            ) : !outline ? (
              <p>Verifying and parsing source…</p>
            ) : (
              <>
                {outline.limited && (
                  <p className="partial">
                    Partial outline · entry limit reached
                  </p>
                )}
                <h3>
                  Imports, re-exports and require calls ·{" "}
                  {outline.imports.length}
                </h3>
                <p>
                  Path matches are candidates. Aliases and installed versions
                  are unresolved.
                </p>
                {outline.imports.map((i, index) => (
                  <div className="fileRow" key={index}>
                    {line(i.line)} {i.specifier}
                    {i.candidates.map((p) => (
                      <button
                        className="chain"
                        key={p}
                        onClick={() => select(p)}
                      >
                        Candidate → {p}
                      </button>
                    ))}
                  </div>
                ))}
                <h3>Declarations · {outline.symbols.length}</h3>
                {outline.symbols.map((s, i) => (
                  <div className="fileRow" key={i}>
                    {line(s.line)} {s.kind} · <strong>{s.name}</strong>
                  </div>
                ))}
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
