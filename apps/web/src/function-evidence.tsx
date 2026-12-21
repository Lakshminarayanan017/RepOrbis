import { useEffect, useRef, useState } from "react";
import type { CodeMap } from "../../api/discovery";
import type { Review } from "./topology";
import { pairCalls, lockState } from "./function-links.ts";

export function FunctionLinks({
  map,
  review,
  edge,
  link,
  show,
}: {
  map: CodeMap;
  review: Review;
  edge: Review["edges"][number];
  link: (file: string, line: number) => string;
  show: (id: number) => void;
}) {
  const [message, report] = useState("");
  const [matches, display] = useState<ReturnType<typeof pairCalls>>([]);
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const consumer = review.results.find((r) => r.name === edge.from);
  const provider = review.results.find((r) => r.name === edge.to);
  const entry = provider?.evidence?.entry;
  const range = consumer?.evidence?.ranges[edge.pkg];
  const pin = lockState(map, edge.pkg, provider?.evidence?.version);
  const blocked =
    pin === "conflict"
      ? "Lockfile version differs. Call links withheld."
      : edge.ambiguous
        ? "Multiple providers share this name."
        : edge.compatibility !== "compatible"
          ? "A compatible version range is required."
          : !entry
            ? "No supported root entry point."
            : !map.packageCalls?.some((c) => c.pkg === edge.pkg)
              ? "No supported root package calls found."
              : map.truncated || map.skipped.limit
                ? "Incomplete repository tree."
                : "";
  async function check() {
    if (!provider?.sha || !entry || busy || blocked) return;
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    display([]);
    report("Checking public provider revision…");
    try {
      const r = await fetch("/account/discovery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: abort.signal,
        body: JSON.stringify({
          url: "https://github.com/" + provider.name,
          sha: provider.sha,
          graph: true,
        }),
      });
      if (!r.ok) throw Error();
      const data = await r.json();
      if (
        data.sha !== provider.sha ||
        data.name !== provider.name ||
        !data.map?.packageExports
      )
        throw Error();
      const pairs = pairCalls(
        map,
        data.map,
        edge,
        entry,
        provider.evidence?.version,
      );
      if (abort.signal.aborted) return;
      display(pairs.slice(0, 40));
      report(
        pairs.length
          ? pairs.length +
              " candidate call" +
              (pairs.length === 1 ? "" : "s") +
              (pairs.length > 40 ? " · first 40 shown" : "")
          : "No unique export matched in the scanned entry point.",
      );
    } catch {
      if (!abort.signal.aborted)
        report(
          "Could not verify the public provider revision. No call links shown.",
        );
    } finally {
      if (!abort.signal.aborted) setBusy(false);
    }
  }
  if (!provider?.sha) return null;
  return (
    <div className="functionLinks">
      <p>
        Range {typeof range === "string" ? range : "unknown"} · Provider{" "}
        {provider.evidence?.version || "unknown"}
      </p>
      <small>
        MANIFEST · {(edge.compatibility ?? "unknown").toUpperCase()}
      </small>
      {blocked ? (
        <p>{blocked}</p>
      ) : (
        <button className="chain" disabled={busy} onClick={check}>
          Check exported calls
        </button>
      )}
      {pin !== "unknown" && consumer?.sha && (
        <a href={link("package-lock.json", 1)} target="_blank" rel="noreferrer">
          npm lock · {map.pins[edge.pkg]} · {pin} ↗
        </a>
      )}
      {message && <p role="status">{message}</p>}
      {matches.map(({ caller, line, target, key }, i) => (
        <div className="evidenceCard" key={i}>
          <small>
            {edge.pkg} · {key || "module.exports"}
          </small>
          <button className="chain" onClick={() => show(caller.id)}>
            {caller.name} → {target.name}
          </button>
          <a href={link(caller.file, line)} target="_blank" rel="noreferrer">
            Call · {caller.file}:{line} ↗
          </a>
          <br />
          <a
            href={
              "https://github.com/" +
              provider.name +
              "/blob/" +
              provider.sha +
              "/" +
              target.file.split("/").map(encodeURIComponent).join("/") +
              "#L" +
              target.line
            }
            target="_blank"
            rel="noreferrer"
          >
            Definition · {target.file}:{target.line} ↗
          </a>
        </div>
      ))}
    </div>
  );
}
