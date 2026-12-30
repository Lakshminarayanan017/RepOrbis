import type { Analysis } from "./workspace.ts";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
const escape = (v: unknown) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
function paths(a: Analysis) {
  return new Set(
    a.findings.flatMap((f) =>
      f.consumers.map((chain) =>
        [
          ...chain.map((n) => n.repository + "/" + n.path + " · " + n.label),
          f.repository + "/" + f.path + " · " + f.field,
        ].join(" → "),
      ),
    ),
  );
}
export function render(a: Analysis, before?: Analysis) {
  const current = paths(a);
  const old = before ? paths(before) : new Set<string>();
  const added = [...current].filter((p) => !old.has(p)),
    removed = [...old].filter((p) => !current.has(p));
  const location = (repo: string, path: string, line: number) =>
    escape(repo + "/" + path + " · L" + line);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>RepOrbis · Local impact</title>
<style>*{box-sizing:border-box}body{max-width:1160px;margin:auto;padding:4%;background:radial-gradient(ellipse at 90% 0,#321856,transparent 48%),#090812;color:#f6f0ff;font:16px/1.55 system-ui;overflow-wrap:anywhere}header,small,code{color:#c5a5ff;font-family:Consolas,monospace}header{letter-spacing:3px;font-weight:bold}h1{font-size:clamp(32px,5vw,54px);margin:20px 0 0;letter-spacing:-1.5px}h2{margin-top:34px}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:14px}article,details,.row{background:#151020;border:1px solid #3d2a56;border-radius:14px;padding:18px;margin:6px 0}strong{color:#d7b6ff}p{color:#c1b9d3}summary{cursor:pointer}summary:focus-visible{outline:2px solid #e9ccff}.flow{display:flex;align-items:center;flex-wrap:wrap;gap:12px;margin:14px 0}.flow span{background:#271a3d;padding:12px;border-radius:8px;border-left:3px solid #b886ff;max-width:100%}.warn{color:#ffce90}code{font-size:13px}h3{margin:0}</style></head><body>
<header>REPORBIS / LOCAL GIT</header><h1>Repository impact</h1>
<p>Repositories · ${a.inventory.length} &nbsp; Package matches · ${a.matches.length} &nbsp; Distinct static paths · ${current.size} &nbsp; Unresolved reads · ${a.unresolved.length}</p>
<p class="warn">Partial coverage · Source evidence only. Deployment is unknown. Missing paths do not prove a change is safe.</p>
<section>${a.inventory
    .map(
      (r) =>
        `<article><h3>${escape(r.id)}</h3>${escape(r.packageName ?? "No root package")} ${escape(r.version ?? "")}<p>${escape(
          Object.entries(r.stack)
            .map(([l, count]) => l + " × " + count)
            .join(" · ") || "No recognized extensions",
        )}</p>${r.files} tracked entries · ${r.analyzed} TS inputs · ${r.skipped} skipped${r.lfsVerified || r.lfsSkipped ? `<br>${r.lfsVerified} LFS verified, ${r.lfsSkipped} LFS skipped` : ""}${r.mount ? `<br>Gitlink ${escape(r.mount.parent)}/${escape(r.mount.path)} at <code>${escape(r.mount.parentCommit)}</code>` : ""}<br><code>${r.commit}</code>${before && before.pins[r.id] !== r.commit ? `<br>Previous <code>${before.pins[r.id]}</code>` : ""}${a.issues.includes(r.id) ? '<p class="warn">Compiler diagnostics · confirmation withheld</p>' : ""}</article>`,
    )
    .join("")}</section>
<h2>Package relationships</h2><p>Linked means an explicit mapping with an exact declared version. A candidate needs verification.</p>
${a.matches.map((m) => `<div class="row">${escape(m.from)} → <strong>${escape(m.to)}</strong> &nbsp; <code>${escape(m.name)}</code> · ${escape(m.status)}</div>`).join("") || "No matching root dependencies."}
${before ? `<h2>Since the previous scan</h2><p>${added.length} newly visible · ${removed.length} no longer observed. Changes in mappings or coverage can affect these counts.</p>${[...added.map((p) => "+ " + p), ...removed.map((p) => "− " + p)].map((p) => '<div class="row">' + escape(p) + "</div>").join("")}` : ""}
${a.unresolved.length ? "<h2>Unresolved reads</h2>" + a.unresolved.map((r) => '<div class="row">' + location(r.repository, r.path, r.line) + " · " + escape(r.caller) + " reads <strong>" + escape(r.field) + "</strong> · target unverified</div>").join("") : ""}
<h2>Field impact</h2><p>Expand a field to inspect exported callers and declaration locations. Paths run from the caller to the field.</p>
${
  a.findings
    .map(
      (
        f,
      ) => `<details ${f.consumers.length ? "open" : ""}><summary><strong>${escape(f.field)}</strong> · ${location(f.repository, f.path, f.line)} · ${f.consumers.length} consumers</summary>
${f.consumers.map((chain) => '<div class="flow">' + chain.map((n) => "<span>" + escape(n.label) + "<br><small>" + location(n.repository, n.path, n.line) + "</small></span> → ").join("") + "<span>" + escape(f.field) + "</span></div>").join("") || "<p>No exported caller confirmed.</p>"}
${f.reasons.length ? "<small>" + escape(f.reasons.join(" · ")) + "</small>" : ""}</details>`,
    )
    .join("") || "No supported interface fields."
}</body></html>`;
}
export function save(a: Analysis, dir: string) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(dir, "history.sqlite"));
  const file = join(dir, "impact-" + randomUUID() + ".html");
  try {
    db.exec(
      "PRAGMA busy_timeout=5000;CREATE TABLE IF NOT EXISTS scans(id INTEGER PRIMARY KEY,workspace TEXT,body TEXT); BEGIN IMMEDIATE",
    );
    const last = db
      .prepare(
        "SELECT body FROM scans WHERE workspace=? ORDER BY id DESC LIMIT 1",
      )
      .get(a.id);
    const previous: Analysis | undefined = last
      ? JSON.parse(String(last.body))
      : undefined;
    writeFileSync(file, render(a, previous), { flag: "wx", mode: 0o600 });
    db.prepare("INSERT INTO scans(workspace,body) VALUES(?,?)").run(
      a.id,
      JSON.stringify(a),
    );
    db.exec("COMMIT");
    return file;
  } finally {
    db.close();
  }
}
