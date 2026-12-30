import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";

type Policy = {
  tenant: string;
  epoch: number;
  state: "offline" | "active" | "removed" | "hold" | "deleted";
  until: number;
  members: Record<
    string,
    { role: "reader" | "issues" | "worker"; repos: string[] }
  >;
};
type Session = { tenant: string; actor: string; epoch: number; until: number };

// Trusted administration only. Keep this authority outside index backup/restore.
export function authority(file: string, now = Date.now) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL;
 CREATE TABLE IF NOT EXISTS policies(tenant TEXT PRIMARY KEY,epoch INTEGER NOT NULL,body TEXT NOT NULL);`);
  const sessions = new Map<string, Session>();
  function current(tenant: string): Policy | undefined {
    const row = db
      .prepare("SELECT body FROM policies WHERE tenant=?")
      .get(tenant);
    if (row) return JSON.parse(String(row.body));
  }
  function locked<T>(fn: () => T) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const value = fn();
      db.exec("COMMIT");
      return value;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function apply(policy: Policy, directory = false) {
    return locked(() => {
      const old = current(policy.tenant);
      if (
        !policy.tenant ||
        !Number.isSafeInteger(policy.epoch) ||
        policy.epoch < 1 ||
        policy.epoch <= (old?.epoch ?? 0) ||
        old?.state === "deleted" ||
        (directory && old && !["active", "offline"].includes(old.state)) ||
        !["offline", "active", "removed", "hold", "deleted"].includes(
          policy.state,
        ) ||
        !Number.isSafeInteger(policy.until)
      )
        throw Error("Invalid policy transition");
      if (policy.state === "active") {
        for (const [actor, m] of Object.entries(policy.members)) {
          if (
            !actor ||
            !["reader", "issues", "worker"].includes(m.role) ||
            !Array.isArray(m.repos) ||
            m.repos.some((r) => typeof r !== "string" || !r)
          )
            throw Error("Invalid membership");
        }
      }
      const record =
        policy.state === "active" ? policy : { ...policy, members: {} };
      db.prepare("INSERT OR REPLACE INTO policies VALUES(?,?,?)").run(
        policy.tenant,
        policy.epoch,
        JSON.stringify(record),
      );
    });
  }
  function issue(tenant: string, actor: string, until: number) {
    const p = current(tenant);
    const time = now();
    if (
      !p ||
      p.state !== "active" ||
      !Object.hasOwn(p.members, actor) ||
      !Number.isSafeInteger(until) ||
      until <= time ||
      until > p.until
    )
      throw Error("Unavailable");
    for (const [key, s] of sessions) if (s.until <= time) sessions.delete(key);
    const token = randomUUID();
    sessions.set(token, { tenant, actor, epoch: p.epoch, until });
    return token;
  }
  function lookup(token: string, worker: boolean) {
    const s = sessions.get(token);
    if (!s || s.until <= now()) return;
    const p = current(s.tenant);
    if (!p || p.state !== "active" || p.epoch !== s.epoch) return;
    if (p.until <= now()) return null;
    const m = Object.hasOwn(p.members, s.actor)
      ? p.members[s.actor]
      : undefined;
    if (
      !m ||
      (worker ? m.role !== "worker" : !["reader", "issues"].includes(m.role))
    )
      return;
    return {
      tenant: s.tenant,
      actor: s.actor,
      epoch: s.epoch,
      repos: m.role === "issues" ? [] : m.repos,
      restricted: true,
    };
  }
  return {
    apply: (policy: Policy) => apply(policy),
    applyDirectory: (policy: Policy) => apply(policy, true),
    issue,
    resolve: (token: string) => lookup(token, false),
    // Serialize admission and publication with tenant-wide policy changes.
    withWorker<T>(
      token: string,
      fn: (grant: NonNullable<ReturnType<typeof lookup>>) => T,
    ) {
      return locked(() => {
        const grant = lookup(token, true);
        if (grant) return fn(grant);
      });
    },
    disposition(tenant: string) {
      const state = current(tenant)?.state;
      return state === "hold"
        ? "pending"
        : state === "deleted"
          ? "tombstoned"
          : state;
    },
    revoke: (token: string) => sessions.delete(token),
    close() {
      sessions.clear();
      db.close();
    },
  };
}
