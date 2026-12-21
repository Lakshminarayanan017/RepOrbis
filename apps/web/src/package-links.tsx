import type { CodeMap } from "../../api/discovery";
import type { Review } from "./topology";
import { useState } from "react";
import { FunctionLinks } from "./function-evidence.tsx";
// Join the current public selection at display time. Never save a different
// repository's identity in the cached source graph.
export function PackageLinks({
  map,
  name,
  review,
  show,
  link,
  navigate,
}: {
  map: CodeMap;
  name: string;
  review: Review;
  show: (id: number) => void;
  link: (file: string, line: number) => string;
  navigate: (target: string) => void;
}) {
  const [filter, search] = useState("");
  const providers = review.edges.filter((e) => e.from === name);
  if (!providers.length) return null;
  const candidates = [...new Set(providers.map((e) => e.pkg))];
  const matches = map.packages.filter((p) => candidates.includes(p.pkg));
  const filtered = matches.filter((p) => !filter || p.pkg === filter);
  const pinned = (target: string) => {
    const repo = review.results.find((r) => r.name === target);
    if (!repo?.sha) return null;
    return (
      <div key={target}>
        <a
          href={
            "https://github.com/" +
            repo.name +
            "/blob/" +
            repo.sha +
            "/package.json"
          }
          target="_blank"
          rel="noreferrer"
        >
          {repo.name} · {repo.sha.slice(0, 8)} ↗
        </a>
      </div>
    );
  };
  return (
    <details className="pkgLinks">
      <summary>
        Cross-repository evidence · {matches.length}{" "}
        {matches.length === 1 ? "site" : "sites"}
      </summary>
      <p>
        Source references match declared dependencies. Provider identity and
        installed versions remain unverified.
      </p>
      <small>CONSUMER MANIFEST</small>
      {pinned(name)}
      <select
        aria-label="Filter package evidence"
        value={filter}
        onChange={(e) => search(e.target.value)}
      >
        <option value="">All matched packages</option>
        {candidates.map((pkg) => (
          <option key={pkg} value={pkg}>
            {pkg}
          </option>
        ))}
      </select>
      {candidates
        .filter((pkg) => !filter || filter === pkg)
        .map((pkg) => {
          const refs = filtered.filter((p) => p.pkg === pkg);
          const targets = providers.filter((e) => e.pkg === pkg);
          return (
            <div key={pkg} className="evidenceCard">
              <strong>{pkg}</strong>
              <p>
                {targets.length > 1
                  ? "Ambiguous providers"
                  : "Candidate provider"}
              </p>
              {targets.map((t) => (
                <div key={t.to}>
                  {pinned(t.to)}
                  <FunctionLinks
                    map={map}
                    review={review}
                    edge={t}
                    link={link}
                    show={show}
                  />
                  <button className="chain" onClick={() => navigate(t.to)}>
                    Explore {t.to}
                  </button>
                </div>
              ))}
              {!refs.length && (
                <p>No literal reference found in scanned files.</p>
              )}
              {refs.slice(0, 40).map((r, i) => {
                const path = map.nodes[r.file].file;
                return (
                  <div key={i}>
                    <button className="chain" onClick={() => show(r.file)}>
                      {r.kind} · {path}
                    </button>
                    <a
                      href={link(path, r.line)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Source line {r.line} ↗
                    </a>
                  </div>
                );
              })}
              {refs.length > 40 && (
                <small>First 40 of {refs.length} sites</small>
              )}
            </div>
          );
        })}
    </details>
  );
}
