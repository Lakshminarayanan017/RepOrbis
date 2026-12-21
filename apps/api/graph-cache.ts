import { DatabaseSync } from "node:sqlite";
import type { CodeMap } from "./discovery.ts";

// Bump when the extraction rules, serialized graph or limits change.
const profile = "m522-shape1-gocs2-java2-py1-ts5.9.3-v1";
const week = 7 * 86400000;

export class GraphCache {
  private db: DatabaseSync;
  private blobs = new Map<string, Buffer>();
  private bytes = 0;
  readonly persistent: boolean;
  constructor(path = ":memory:") {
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
    const row = this.db
      .prepare("SELECT payload FROM graphs WHERE key=?")
      .get([profile, repo, tree].join(":"));
    if (!row) return;
    try {
      const map: CodeMap = JSON.parse(String(row.payload));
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
    const payload = JSON.stringify(map);
    if (Buffer.byteLength(payload) > 4 * 1024 * 1024) return false;
    this.db
      .prepare("INSERT OR REPLACE INTO graphs VALUES(?,?,?)")
      .run([profile, repo, tree].join(":"), Date.now(), payload);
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
  close() {
    this.blobs.clear();
    this.db.close();
  }
}
