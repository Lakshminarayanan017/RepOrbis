import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type { CodeMap } from "./discovery.ts";

// Bump when the extraction rules, serialized graph or limits change.
const profile = "m6a2-shape1-gocs2-java2-py1-ts5.9.3-v1";
function receipt(key: string, payload: string) {
  return createHash("sha256")
    .update(key + "\0" + payload)
    .digest("hex");
}
const week = 7 * 86400000;

export class GraphCache {
  private db: DatabaseSync;
  private blobs = new Map<string, Buffer>();
  private bytes = 0;
  readonly persistent: boolean;
  private readonly namespace: string;
  constructor(path = ":memory:", policy = "[]") {
    this.namespace =
      profile + ":" + createHash("sha256").update(policy).digest("hex");
    this.persistent = path !== ":memory:";
    this.db = new DatabaseSync(path);
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS graphs(key TEXT PRIMARY KEY, saved INTEGER NOT NULL, payload TEXT NOT NULL) STRICT",
    );
    this.prune();
  }
  private prune() {
    this.db
      .prepare("DELETE FROM graphs WHERE saved < ?")
      .run(Date.now() - week);
    this.db.exec(
      "DELETE FROM graphs WHERE rowid IN (SELECT rowid FROM graphs ORDER BY saved DESC,rowid DESC LIMIT -1 OFFSET 24)",
    );
  }
  get(repo: number, tree: string): CodeMap | undefined {
    this.prune();
    const key = [this.namespace, repo, tree].join(":");
    const row = this.db
      .prepare("SELECT payload FROM graphs WHERE key=?")
      .get(key);
    if (!row) return;
    try {
      const raw = String(row.payload);
      if (raw[64] !== "\n" || receipt(key, raw.slice(65)) !== raw.slice(0, 64))
        return;
      const map: CodeMap = JSON.parse(raw.slice(65));
      if (
        Array.isArray(map.nodes) &&
        Array.isArray(map.edges) &&
        map.nodes.every((n, i) => n.id === i) &&
        map.edges.every((e) => map.nodes[e.from] && map.nodes[e.to])
      )
        return map;
    } catch {
      /* A broken row is a miss. */
    }
  }
  put(repo: number, tree: string, map: CodeMap) {
    if (
      map.failed.length ||
      map.truncated ||
      map.lockUnavailable ||
      map.contractFailed?.length ||
      map.schemaFailed?.length
    )
      return false;
    const key = [this.namespace, repo, tree].join(":");
    const text = JSON.stringify(map);
    const payload = receipt(key, text) + "\n" + text;
    if (Buffer.byteLength(payload) > 4 * 1024 * 1024) return false;
    this.db
      .prepare("INSERT OR REPLACE INTO graphs VALUES(?,?,?)")
      .run(key, Date.now(), payload);
    this.prune();
    return true;
  }
  // Keep source bytes in process memory only, partitioned by GitHub repository.
  read(repo: number, sha: string) {
    return this.blobs.get(repo + ":" + sha);
  }
  remember(repo: number, sha: string, data: Buffer) {
    const key = repo + ":" + sha;
    if (this.blobs.has(key)) return;
    this.blobs.set(key, data);
    this.bytes += data.length;
    while (this.bytes > 12 * 1024 * 1024 || this.blobs.size > 1000) {
      const first = this.blobs.keys().next().value!;
      this.bytes -= this.blobs.get(first)!.length;
      this.blobs.delete(first);
    }
  }
  // Repository IDs are stable across renames. Drop all policy namespaces
  // for this repository, including profiles from earlier versions.
  revoke(repo: number) {
    if (!Number.isSafeInteger(repo) || repo <= 0) return;
    const prefix = repo + ":";
    for (const [key, data] of this.blobs) {
      if (!key.startsWith(prefix)) continue;
      this.blobs.delete(key);
      this.bytes -= data.length;
    }
    this.db
      .prepare("DELETE FROM graphs WHERE key GLOB ?")
      .run("*:" + repo + ":*");
  }
  close() {
    this.blobs.clear();
    this.db.close();
  }
}
