import { createHash } from "node:crypto";
import { bounded } from "./discovery.ts";
import {
  inventory,
  parseLfs,
  readExclusions,
  safePath,
} from "../worker/inventory.ts";
import { metadataFiles, projects } from "../worker/projects.ts";

function oid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{40}$/.test(value);
}
// Public, unauthenticated requests only. Build every request from a fixed
// origin, including pagination. Do not follow provider-supplied URLs.
export async function gitlabInventory(
  url: string,
  pin?: string,
  send: typeof fetch = fetch,
  signal = AbortSignal.timeout(90000),
  resolveLfs = false,
) {
  const path =
    /^https:\/\/gitlab\.com\/([A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)+)$/
      .exec(url)?.[1]
      ?.replace(/\.git$/, "");
  if (
    !path ||
    !safePath(path) ||
    path.split("/").some((x) => x === "-" || x.startsWith(".")) ||
    (pin !== undefined && !oid(pin))
  )
    throw Error("Expected a GitLab.com project URL and optional full commit");
  const rules = readExclusions();
  const base = "https://gitlab.com/api/v4/projects/";
  async function request(suffix: string) {
    signal.throwIfAborted();
    return send(base + suffix, {
      signal,
      redirect: "error",
      credentials: "omit",
    });
  }
  async function json(suffix: string) {
    return JSON.parse(
      (await bounded(await request(suffix), 512000)).toString("utf8"),
    );
  }
  async function authorize(id?: number) {
    const project = await json(encodeURIComponent(path!));
    if (
      !Number.isSafeInteger(project.id) ||
      project.id <= 0 ||
      (id !== undefined && project.id !== id) ||
      project.visibility !== "public" ||
      project.path_with_namespace !== path ||
      (project.repository_access_level !== undefined &&
        project.repository_access_level !== "enabled")
    )
      throw Error("Public project unavailable");
    return project;
  }
  const project = await authorize();
  const ref = pin ?? project.default_branch;
  if (
    typeof ref !== "string" ||
    !ref ||
    ref.length > 255 ||
    ref === "." ||
    ref === ".."
  )
    throw Error("Missing project revision");
  const repo = project.id + "/repository/";
  const commit = (await json(repo + "commits/" + encodeURIComponent(ref))).id;
  if (!oid(commit) || (pin && pin !== commit)) throw Error("Revision mismatch");
  const entries = [],
    seen = new Set<string>();
  let truncated = true;
  for (let page = 1; page <= 50; page++) {
    const response = await request(
      repo + "tree?recursive=true&per_page=100&page=" + page + "&ref=" + commit,
    );
    const next = response.headers.get("x-next-page");
    const rows = JSON.parse((await bounded(response, 512000)).toString("utf8"));
    if (
      !Array.isArray(rows) ||
      rows.length > 100 ||
      (next !== null && next !== "" && next !== String(page + 1))
    )
      throw Error("Invalid tree pagination");
    for (const row of rows) {
      if (
        !row ||
        !oid(row.id) ||
        typeof row.path !== "string" ||
        seen.has(row.path) ||
        !["tree", "blob", "commit"].includes(row.type)
      )
        throw Error("Invalid tree entry");
      seen.add(row.path);
      // GitLab tree rows omit sizes. Zero is internal to candidate selection.
      entries.push({
        sha: row.id,
        path: row.path,
        mode: row.mode,
        type: row.type,
        size: 0,
      });
    }
    if (next === "" || (next === null && rows.length < 100)) {
      truncated = false;
      break;
    }
    if (!rows.length) throw Error("Empty intermediate page");
  }
  const tree = inventory({ tree: entries, truncated }, rules);
  const texts = new Map<string, string>();
  const lfs: {
    path: string;
    status: "pointer" | "over-budget" | "verified";
  }[] = [];
  let remaining = 1024 * 1024;
  for (const file of metadataFiles(tree.files).selected) {
    if (remaining <= 0) break;
    const limit = Math.min(65536, remaining);
    let bytes: Buffer;
    try {
      bytes = await bounded(
        await request(repo + "blobs/" + file.sha + "/raw"),
        limit,
      );
    } catch (e) {
      if (e instanceof Error && e.message === "size") {
        remaining -= limit;
        continue;
      }
      throw e;
    }
    remaining -= bytes.length;
    if (
      createHash("sha1")
        .update("blob " + bytes.length + "\0")
        .update(bytes)
        .digest("hex") !== file.sha
    )
      throw Error("Manifest mismatch");
    const pointer = parseLfs(bytes.toString("utf8"));
    if (pointer) {
      if (!resolveLfs) {
        lfs.push({ path: file.path, status: "pointer" });
        continue;
      }
      if (
        !Number.isSafeInteger(pointer.size) ||
        pointer.size > Math.min(remaining, 65536)
      ) {
        lfs.push({ path: file.path, status: "over-budget" });
        continue;
      }
      const raw = await request(
        repo +
          "files/" +
          encodeURIComponent(file.path) +
          "/raw?lfs=true&ref=" +
          commit,
      );
      bytes = await bounded(raw, pointer.size);
      if (
        bytes.length !== pointer.size ||
        createHash("sha256").update(bytes).digest("hex") !== pointer.oid
      )
        throw Error("LFS manifest mismatch");
      remaining -= bytes.length;
      lfs.push({ path: file.path, status: "verified" });
    }
    try {
      texts.set(
        file.path,
        new TextDecoder("utf-8", { fatal: true }).decode(bytes),
      );
    } catch {
      /* reported as a gap */
    }
  }
  const layout = projects(tree.files, texts);
  await authorize(project.id);
  signal.throwIfAborted();
  return {
    provider: "gitlab.com",
    project: path,
    repositoryId: project.id,
    commit,
    ...tree,
    lfs,
    files: tree.files.map(({ path, sha, language, marker }) => ({
      path,
      sha,
      language,
      marker,
    })),
    layout,
  };
}
