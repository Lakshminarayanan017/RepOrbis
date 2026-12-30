import { lfsPointer } from "../worker/inventory.ts";
import { createHash, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { localObjects, type LfsResult } from "./objects.ts";
import { pin, scopedRules, type Selection } from "./git.ts";
import { inventoryEntries } from "../worker/inventory.ts";
import { projects, metadataFiles } from "../worker/projects.ts";
const digest = (text: string) =>
  createHash("sha256").update(text).digest("hex");
type Root = ReturnType<typeof pin>;
const version = "6a1";
// Decode one record at a time. Avoid retaining a second array of raw Git
// entries, and look up sizes only for accepted, distinct blobs.
export function* treeEntries(raw: Buffer) {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let start = 0,
    count = 0;
  while (start < raw.length) {
    if (++count > 250000) throw Error("Git inventory entry limit exceeded");
    const end = raw.indexOf(0, start);
    if (end < 0) throw Error("Incomplete Git tree");
    const line = decoder.decode(raw.subarray(start, end));
    const tab = line.indexOf("\t");
    const match = /^(\d{6}) (blob|commit) ([a-f0-9]{40}|[a-f0-9]{64})$/.exec(
      line.slice(0, tab),
    );
    if (tab < 0 || !match) throw Error("Malformed Git tree");
    const [, mode, type, sha] = match;
    yield { mode, type, sha, path: line.slice(tab + 1), size: 0 };
    start = end + 1;
  }
}
function readTree(repo: Root, rules: string[]) {
  const raw = repo.git(["ls-tree", "-rz", repo.commit]);
  const tree = inventoryEntries(
    treeEntries(raw),
    rules,
    100000,
    repo.commit.length,
  );
  const ids = [...new Set(tree.files.map((f) => f.sha))];
  const sizes = new Map<string, number>();
  for (let i = 0; i < ids.length; i += 4096) {
    const batch = ids.slice(i, i + 4096);
    const rows = repo
      .git(["cat-file", "--batch-check"], batch.join("\n") + "\n")
      .toString("ascii")
      .split("\n");
    if (rows.length !== batch.length + 1 || rows.pop() !== "")
      throw Error("Incomplete Git size response");
    for (const [j, oid] of batch.entries()) {
      const [hash, type, length, ...extra] = rows[j].split(" ");
      if (
        hash !== oid ||
        type !== "blob" ||
        extra.length ||
        !/^\d+$/.test(length) ||
        !Number.isSafeInteger(Number(length))
      )
        throw Error("Invalid Git blob size");
      sizes.set(oid, Number(length));
    }
  }
  for (const file of tree.files) {
    file.size = sizes.get(file.sha)!;
    file.readable = file.readable && file.size <= 65536;
  }
  return tree;
}
export function snapshot(repo: Root, rules = scopedRules(repo.mount)) {
  const tree = readTree(repo, rules);
  const { selected } = metadataFiles(tree.files);
  const pointers = tree.files.filter((f) => f.size >= 120 && f.size <= 1024);
  const targets = [
    ...new Map(
      [...selected, ...pointers.slice(0, 4096)].map((f) => [f.path, f]),
    ).values(),
  ];
  const readObject = localObjects(repo.gitDir);
  const objects: { path: string; status: LfsResult["status"] }[] = [];
  const texts = new Map<string, string>(),
    lfs: string[] = [];
  for (let i = 0; i < targets.length; i += 256) {
    const batch = targets.slice(i, i + 256);
    const raw = repo.git(
      ["cat-file", "--batch"],
      batch.map((f) => f.sha).join("\n") + "\n",
    );
    let offset = 0;
    for (const f of batch) {
      const header = raw.indexOf(10, offset),
        end = header + 1 + f.size;
      if (
        header < 0 ||
        raw.subarray(offset, header).toString() !== f.sha + " blob " + f.size ||
        raw[end] !== 10
      )
        throw Error("Invalid Git object frame");
      const body = raw.subarray(header + 1, end);
      if (
        createHash(f.sha.length === 40 ? "sha1" : "sha256")
          .update("blob " + f.size + "\0")
          .update(body)
          .digest("hex") !== f.sha
      )
        throw Error("Git object mismatch");
      offset = end + 1;
      let text;
      try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(body);
      } catch {
        continue;
      }
      if (lfsPointer(text)) {
        lfs.push(f.path);
        if (repo.lfs) {
          const result = readObject(
            text,
            selected.includes(f) ? 65536 : 8 * 1024 * 1024,
          );
          objects.push({ path: f.path, status: result.status });
          if (result.status === "verified" && selected.includes(f)) {
            try {
              texts.set(
                f.path,
                new TextDecoder("utf-8", { fatal: true }).decode(result.bytes),
              );
            } catch {
              /* invalid manifests are reported as gaps */
            }
          }
        }
      } else if (selected.includes(f)) texts.set(f.path, text);
    }
    if (offset !== raw.length) throw Error("Unexpected batch data");
  }
  const layout = projects(tree.files, texts);
  const languages: Record<string, number> = {};
  for (const f of tree.files)
    languages[f.language] = (languages[f.language] ?? 0) + 1;
  return {
    version,
    id: repo.id,
    commit: repo.commit,
    files: tree.files,
    skipped: tree.skipped,
    submodules: tree.submodules,
    symlinks: tree.symlinks,
    policyExcluded: tree.policyExcluded,
    languages,
    layout,
    lfs,
    ...(repo.lfs ? { objects } : {}),
    uncheckedPointers: Math.max(0, pointers.length - 4096),
  };
}
type Snapshot = ReturnType<typeof snapshot>;
export function delta(before: Snapshot, after: Snapshot) {
  if (before.id !== after.id || before.skipped.limit || after.skipped.limit)
    throw Error("Cannot compare incomplete or unrelated snapshots");
  const left = new Map(before.files.map((f) => [f.path, f.sha]));
  let added = 0,
    changed = 0;
  for (const f of after.files) {
    if (!left.has(f.path)) added++;
    else if (left.get(f.path) !== f.sha) changed++;
    left.delete(f.path);
  }
  return { added, changed, removed: left.size };
}
function unpack(payload: unknown, receipt: unknown, key: string): Snapshot {
  if (typeof payload !== "string" || digest(key + "\0" + payload) !== receipt)
    throw Error("Snapshot receipt mismatch");
  return JSON.parse(payload);
}
// Keep the last complete report visible while a newer pin is being indexed.
export class SnapshotQueue {
  readonly db: DatabaseSync;
  constructor(file: string) {
    this.db = new DatabaseSync(file);
    this.db.exec(
      "PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS jobs (key TEXT PRIMARY KEY, revision TEXT NOT NULL, token TEXT, expires INTEGER, attempts INTEGER NOT NULL, payload TEXT, receipt TEXT, published TEXT) STRICT",
    );
  }
  close() {
    this.db.close();
  }
  run(
    selection: Selection,
    options: {
      resume?: boolean;
      clean?: boolean;
      now?: () => number;
      build?: typeof snapshot;
    } = {},
  ) {
    const now = options.now ?? Date.now;
    const rules = scopedRules(selection.mount);
    const token = randomUUID();
    const base = pin({
      ...selection,
      pin: options.resume && !selection.mount ? undefined : selection.pin,
    });
    const scope =
      selection.lfs || selection.mount
        ? [
            !!selection.lfs,
            selection.mount?.parent,
            selection.mount?.path,
            ...(selection.mount?.ancestors ?? []),
          ]
        : [];
    const key = digest(
      JSON.stringify([
        version,
        "workspace-3",
        base.id,
        base.cwd,
        rules,
        ...scope,
      ]),
    );
    const prior = this.db.prepare("SELECT * FROM jobs WHERE key=?").get(key);
    const before =
      prior?.payload && !options.clean
        ? unpack(prior.payload, prior.receipt, key)
        : undefined;
    if (options.resume && !prior)
      throw Error("No previous job for this root, alias and exclusion policy");
    if (options.resume && selection.mount && selection.pin !== prior?.revision)
      throw Error("Saved child revision does not match the parent gitlink");
    const repo = options.resume
      ? pin({ ...selection, pin: String(prior!.revision) })
      : base;
    if (
      !selection.lfs &&
      before &&
      before.commit === repo.commit &&
      prior?.revision === repo.commit &&
      prior.token === null
    )
      return {
        report: before,
        reused: true,
        attempts: Number(prior.attempts),
        changes: undefined,
      };
    const time = now();
    const claim = this.db
      .prepare(
        "INSERT INTO jobs(key,revision,token,expires,attempts) VALUES(?,?,?,?,1) ON CONFLICT(key) DO UPDATE SET revision=excluded.revision, token=excluded.token, expires=excluded.expires, attempts=CASE WHEN jobs.revision=excluded.revision THEN jobs.attempts+1 ELSE 1 END WHERE (jobs.token IS NULL OR jobs.expires<=?) AND jobs.revision IS ? AND jobs.receipt IS ? AND jobs.attempts IS ? RETURNING attempts",
      )
      .get(
        key,
        repo.commit,
        token,
        time + 120000,
        time,
        prior?.revision ?? null,
        prior?.receipt ?? null,
        prior?.attempts ?? null,
      );
    if (!claim) throw Error("An inventory job already owns this root");
    try {
      const report = (options.build ?? snapshot)(repo, rules);
      if (report.commit !== repo.commit || report.id !== repo.id)
        throw Error("Unexpected revision");
      const payload = JSON.stringify(report);
      const receipt = digest(key + "\0" + payload);
      const changes =
        before && !before.skipped.limit && !report.skipped.limit
          ? delta(before, report)
          : undefined;
      const saved = this.db
        .prepare(
          "UPDATE jobs SET token=NULL, expires=NULL, payload=?, receipt=?, published=revision WHERE key=? AND token=? AND expires>?",
        )
        .run(payload, receipt, key, token, now());
      if (saved.changes !== 1) throw Error("Inventory lease expired");
      return {
        report,
        reused: false,
        attempts: Number(claim.attempts),
        changes,
      };
    } catch (error) {
      this.db
        .prepare(
          "UPDATE jobs SET token=NULL, expires=NULL WHERE key=? AND token=?",
        )
        .run(key, token);
      throw error;
    }
  }
}
