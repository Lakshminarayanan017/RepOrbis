import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { hash, type Snapshot } from "../../apps/worker/index.ts";
import ts from "typescript";
import { randomUUID } from "node:crypto";

export type Lease = {
  tenant: string;
  workspace: string;
  expected: number;
  token: string;
  input: string;
};
export function createStore(
  file: string | DatabaseSync = ":memory:",
  now = Date.now,
) {
  const db = typeof file === "string" ? new DatabaseSync(file) : file;
  try {
    db.exec(
      "PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; BEGIN IMMEDIATE",
    );
    const version = db.prepare("PRAGMA user_version").get()!.user_version;
    if (version === 0) {
      db.exec(readFileSync("docs/mark-3/reference.sql", "utf8"));
      db.exec(`CREATE TABLE payload(tenant TEXT,workspace TEXT,revision INTEGER,body TEXT,PRIMARY KEY(tenant,workspace,revision));
      CREATE TABLE indexing(tenant TEXT NOT NULL,workspace TEXT NOT NULL,input TEXT NOT NULL,
        expected INTEGER NOT NULL, token TEXT NOT NULL, expires INTEGER NOT NULL,
        state TEXT NOT NULL CHECK(state IN ('running','done','failed','cancelled')),
        attempts INTEGER NOT NULL, PRIMARY KEY(tenant,workspace));
      PRAGMA user_version=1;`);
    } else if (version !== 1) throw Error("Unknown index schema");
    db.exec("COMMIT");
  } catch (error) {
    db.close();
    throw error;
  }
  const current = (tenant: string, workspace: string) =>
    Number(
      db
        .prepare(
          "SELECT revision FROM active_view WHERE tenant=? AND workspace=?",
        )
        .get(tenant, workspace)?.revision ?? 0,
    );
  function job(tenant: string, workspace: string) {
    return db
      .prepare("SELECT * FROM indexing WHERE tenant=? AND workspace=?")
      .get(tenant, workspace);
  }
  // Serialize acquisition with publication so the lease always pins a real predecessor.
  function claim(
    tenant: string,
    workspace: string,
    input: string,
    ttl: number,
    force = false,
  ): Lease | undefined {
    if (!Number.isSafeInteger(ttl) || ttl < 1)
      throw Error("Invalid lease duration");
    db.exec("BEGIN IMMEDIATE");
    try {
      const previous = job(tenant, workspace);
      const expected = current(tenant, workspace);
      const time = now();
      if (previous?.state === "running" && Number(previous.expires) > time)
        throw Error("Index busy");
      if (
        !force &&
        previous?.state === "done" &&
        previous.input === input &&
        Number(previous.expected) + 1 === expected
      ) {
        db.exec("COMMIT");
        return;
      }
      const token = randomUUID();
      const attempts =
        previous?.input === input && previous.expected === expected
          ? Number(previous.attempts) + 1
          : 1;
      db.prepare(
        "INSERT OR REPLACE INTO indexing VALUES(?,?,?,?,?,?,'running',?)",
      ).run(tenant, workspace, input, expected, token, time + ttl, attempts);
      db.exec("COMMIT");
      return { tenant, workspace, input, expected, token };
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  function finish(lease: Lease, state: "failed" | "cancelled" | "done") {
    const result = db
      .prepare(
        `UPDATE indexing SET state=? WHERE tenant=? AND workspace=? AND token=?
      AND expected=? AND input=? AND state='running' AND expires>?`,
      )
      .run(
        state,
        lease.tenant,
        lease.workspace,
        lease.token,
        lease.expected,
        lease.input,
        now(),
      );
    return result.changes === 1;
  }
  function publish(
    tenant: string,
    workspace: string,
    s: Snapshot,
    expected = 0,
    lease?: Lease,
  ) {
    const rev = expected + 1;
    const prefix = [tenant, workspace, rev];
    function insert(table: string, ...args: (string | number | null)[]) {
      const data = [...prefix, ...args];
      db.prepare(
        "INSERT INTO " +
          table +
          " VALUES (" +
          data.map(() => "?").join(",") +
          ")",
      ).run(...data);
    }
    db.exec("BEGIN IMMEDIATE");
    try {
      if (
        lease &&
        (lease.tenant !== tenant ||
          lease.workspace !== workspace ||
          lease.expected !== expected)
      )
        throw Error("Lease scope mismatch");
      if (!lease && job(tenant, workspace)) throw Error("Lease required");
      if (current(tenant, workspace) !== expected)
        throw Error("Stale generation");
      insert(
        "generation",
        s.profile,
        hash(["fixture-v1", ts.version]),
        "staging",
      );
      for (const [repo, pin] of Object.entries(s.pins))
        insert(
          "member",
          repo,
          repo,
          pin,
          s.profile,
          s.issues.includes(repo) ? "partial" : "complete",
        );
      for (const e of s.proof) {
        if (e.commit !== s.pins[e.repository]) throw Error("Mixed pin");
        insert(
          "evidence",
          e.id,
          e.repository,
          e.path,
          hash(e.excerpt),
          e.firstLine,
          e.lastLine,
          "typescript",
        );
      }
      for (const n of s.entities) {
        if (
          !s.proof.some(
            (e) => e.id === n.evidence && e.repository === n.repository,
          )
        )
          throw Error("Missing evidence");
        insert(
          "entity",
          n.id,
          n.repository,
          n.id,
          n.field ? "field" : "function",
          n.label,
        );
      }
      for (const edge of s.edges) {
        const id = hash(edge);
        for (const key of [edge.source, edge.target])
          if (
            key &&
            !s.entities.some(
              (n) => n.id === key && edge.evidence.includes(n.evidence),
            )
          )
            throw Error("Missing proof");
        insert(
          "claim",
          id,
          edge.source,
          edge.relation,
          edge.target,
          edge.target ? "resolved" : "unresolved",
          edge.basis,
          "prod",
          edge.name,
          edge.evidence[0],
        );
        for (const proof of edge.evidence.slice(1))
          insert("supporting_evidence", id, proof);
      }
      insert("payload", JSON.stringify(s));
      const set = (state: string) =>
        db
          .prepare(
            "UPDATE generation SET state=? WHERE tenant=? AND workspace=? AND revision=?",
          )
          .run(state, ...prefix);
      set("validated");
      insert("publication", hash(s), new Date().toISOString());
      db.prepare(
        "INSERT INTO active_view VALUES (?,?,?) ON CONFLICT(tenant,workspace) DO UPDATE SET revision=excluded.revision",
      ).run(...prefix);
      set("published");
      if (lease && !finish(lease, "done")) throw Error("Lost lease");
      db.exec("COMMIT");
      return rev;
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }
  function read(tenant: string, workspace: string, revision: number): Snapshot {
    const row = db
      .prepare(
        "SELECT body,manifest_digest FROM payload JOIN publication USING(tenant,workspace,revision) WHERE tenant=? AND workspace=? AND revision=?",
      )
      .get(tenant, workspace, revision);
    if (!row) throw Error("Missing generation");
    const snapshot = JSON.parse(String(row.body));
    if (hash(snapshot) !== row.manifest_digest)
      throw Error("Snapshot receipt mismatch");
    return snapshot;
  }
  const membership = db.prepare(
    "SELECT 1 FROM member WHERE tenant=? AND workspace=? AND revision=? AND repository=? LIMIT 1",
  );
  return {
    canRead(
      tenant: string,
      workspace: string,
      revision: number,
      repositories: string[],
    ) {
      return repositories.some(
        (repo) => !!membership.get(tenant, workspace, revision, repo),
      );
    },
    current,
    publish,
    read,
    job,
    claim,
    release: (lease: Lease, state: "cancelled" | "failed") =>
      finish(lease, state),
    close: () => db.close(),
  };
}
