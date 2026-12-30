import { ScanQueue } from "./scan-queue.ts";
import { publicTree } from "./tree.ts";
import { metadataFiles, projects } from "../worker/projects.ts";
import { appendGraph } from "./language-facts.ts";
import { typedGraph, csharp, type Parsed } from "./typed.ts";
import { javaGraph, mergeJava } from "./java.ts";
import { pythonGraph, mergePython } from "./python.ts";
import type { FastifyInstance } from "fastify";
import { createHash } from "node:crypto";
import { Worker } from "node:worker_threads";
import { posix } from "node:path";
import { GraphCache } from "./graph-cache.ts";
import { npmPins } from "./package-evidence.ts";

import {
  inventory,
  lfsPointer,
  readExclusions,
  type FileInfo,
} from "../worker/inventory.ts";
const id = (v: unknown): v is string =>
  typeof v === "string" && /^[a-f0-9]{40}$/.test(v);
export { inventory } from "../worker/inventory.ts";
async function read(
  send: typeof fetch,
  path: string,
  signal: AbortSignal,
  limit = 512000,
) {
  const response = await send("https://api.github.com/repos/" + path, {
    redirect: "error",
    signal,
    headers: { Accept: "application/vnd.github+json" },
  });
  return JSON.parse((await bounded(response, limit)).toString("utf8"));
}
export async function bounded(response: Response, limit: number) {
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw Error([403, 429].includes(response.status) ? "quota" : "unavailable");
  }
  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.length;
    if (bytes > limit) {
      await reader.cancel();
      throw Error("size");
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}
function verified(file: FileInfo, bytes: Buffer) {
  if (
    bytes.length !== file.size ||
    createHash("sha1")
      .update("blob " + bytes.length + "\0")
      .update(bytes)
      .digest("hex") !== file.sha ||
    bytes.includes(0)
  )
    throw Error("parse");
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}
export type CodeFacts = {
  events?: {
    skipped: number;
    sites: {
      broker: "Kafka" | "RabbitMQ";
      direction: "publish" | "subscribe";
      channel: string;
      caller: number;
      line: number;
      target?: number;
      runLine?: number;
    }[];
  };
  schema?: {
    gaps: number;
    models: {
      file: string;
      line: number;
      name: string;
      table: string;
      fields: {
        name: string;
        type: string;
        arity: string;
        line: number;
        id: boolean;
        relation: boolean;
      }[];
    }[];
  };
  contracts: {
    specs: {
      file: string;
      title: string;
      version: string;
      skipped: number;
      operations: {
        method: string;
        path: string;
        operationId: string;
        line: number;
      }[];
    }[];
    rejected: string[];
    omitted: number;
  };
  database: {
    caller: number;
    line: number;
    model: string;
    method: string;
    action: string;
  }[];
  requests: { caller: number; signature: string; line: number }[];
  nodes: {
    role?: string;
    id: number;
    kind: string;
    name: string;
    file: string;
    line: number;
  }[];
  edges: { from: number; to: number; kind: string; line: number }[];
  invalid: string[];
  omitted: number;
  unresolvedCalls: number;
  unresolvedImports: number;
  packages: { pkg: string; file: number; line: number; kind: string }[];
  packageCalls: {
    pkg: string;
    key: string;
    format: string;
    caller: number;
    line: number;
  }[];
  packageExports: {
    path: string;
    key: string;
    format: string;
    id: number;
    signature?: string;
  }[];
  scopes: Record<string, { resolved: number; unresolved: number }>;
  reasons: Record<
    string,
    { count: number; examples: { file: string; line: number }[] }
  >;
};
async function scanTree(
  snapshot: ReturnType<typeof inventory>,
  name: string,
  sha: string,
  send: typeof fetch,
  signal: AbortSignal,
  repoId: number,
  cache: GraphCache,
  stats: { reused: number },
  clean: boolean,
) {
  const rank = (p: string) =>
    /(^|\/)(__tests__|tests?|examples?|benchmarks?|fixtures)(\/|$)|\.(test|spec)\./i.test(
      p,
    )
      ? 2
      : /^(src|lib)\/|^index\./.test(p)
        ? 0
        : 1;
  const eligible = snapshot.files
    .filter(
      (f) =>
        ["JavaScript", "TypeScript", "Python", "Java", "Go", "C#"].includes(
          f.language,
        ) && f.size <= 131072,
    )
    .sort((a, b) => rank(a.path) - rank(b.path));
  let budget = 4 * 1024 * 1024;
  const selected = eligible.slice(0, 320).filter((f) => {
    if (f.size > budget) return false;
    budget -= f.size;
    return true;
  });
  const loaded = new Map<string, string>(),
    lfs: string[] = [];
  function accept(file: FileInfo, bytes: Buffer) {
    const text = verified(file, bytes);
    if (lfsPointer(text)) lfs.push(file.path);
    else loaded.set(file.path, text);
  }
  const lock = snapshot.files.find(
    (f) => f.path === "package-lock.json" && f.size <= 1024 * 1024,
  );
  const specs = snapshot.files.filter((f) =>
    /(^|\/)(openapi|swagger)(?:[.-][\w.-]+)?\.(json|ya?ml)$/i.test(f.path),
  );
  const documents = specs.filter((f) => f.size <= 131072).slice(0, 8);
  const schemas = snapshot.files.filter((f) => f.language === "Prisma");
  const schemaFiles = schemas.filter((f) => f.size <= 131072).slice(0, 8);
  const queue = [
    ...selected,
    ...documents,
    ...schemaFiles,
    ...(lock ? [lock] : []),
  ];
  let cursor = 0,
    stop = false;
  async function lane() {
    while (!stop && cursor < queue.length) {
      const file = queue[cursor++];
      try {
        const prior = clean ? undefined : cache.read(repoId, file.sha);
        if (prior) {
          accept(file, prior);
          stats.reused++;
          continue;
        }
        const url =
          "https://raw.githubusercontent.com/" +
          name +
          "/" +
          sha +
          "/" +
          file.path.split("/").map(encodeURIComponent).join("/");
        const bytes = await bounded(
          await send(url, { redirect: "error", signal }),
          file.size,
        );
        accept(file, bytes);
        cache.remember(repoId, file.sha, bytes);
      } catch (e) {
        if (signal.aborted || (e instanceof Error && e.message === "quota")) {
          stop = true;
          throw e;
        }
      }
    }
  }
  const lanes = await Promise.allSettled(Array.from({ length: 4 }, lane));
  for (const lane of lanes) if (lane.status === "rejected") throw lane.reason;
  const files = selected
    .filter((f) => loaded.has(f.path))
    .map((f) => ({ path: f.path, text: loaded.get(f.path)! }));
  const java = files.filter((f) => /\.java$/i.test(f.path));
  const python = files.filter((f) => /\.py$/i.test(f.path));
  const facts = await runWorker<CodeFacts>(
    "code-map",
    {
      files: files.filter((f) => !/\.(py|java|go|cs)$/i.test(f.path)),
      paths: snapshot.files.map((f) => f.path),
      schemas: schemaFiles
        .filter((f) => loaded.has(f.path))
        .map((f) => ({ path: f.path, text: loaded.get(f.path)! })),
      documents: documents
        .filter((f) => loaded.has(f.path))
        .map((f) => ({ path: f.path, text: loaded.get(f.path)! })),
    },
    30000,
    384,
  );
  let pythonUnavailable = false;
  try {
    await mergePython(
      facts,
      python,
      snapshot.files.map((f) => f.path),
    );
  } catch {
    pythonUnavailable = true;
  }
  let javaUnavailable = false;
  try {
    await mergeJava(
      facts,
      java,
      snapshot.files.map((f) => f.path),
    );
  } catch {
    javaUnavailable = true;
  }
  const typed = await Promise.all(
    (["Go", "C#"] as const).map(async (language) => {
      const group = files.filter((f) =>
        language === "Go" ? /\.go$/i.test(f.path) : /\.cs$/i.test(f.path),
      );
      if (!group.length) return { count: 0 };
      try {
        return {
          count: group.length,
          units: await parseTyped(language, group),
          group,
        };
      } catch {
        return { count: group.length };
      }
    }),
  );
  for (const [i, result] of typed.entries())
    if (result.units && result.group)
      appendGraph(
        facts,
        typedGraph(
          i === 0 ? "Go" : "C#",
          result.group,
          result.units,
          10000 - facts.nodes.length,
          22000 - facts.edges.length,
        ),
      );
  const goUnavailable = !!typed[0].count && !typed[0].units,
    csharpUnavailable = !!typed[1].count && !typed[1].units;
  return {
    ...facts,
    goFiles: typed[0].count,
    csharpFiles: typed[1].count,
    goUnavailable,
    csharpUnavailable,
    javaUnavailable,
    javaFiles: java.length,
    pythonUnavailable,
    pythonFiles: python.length,
    schemaSkipped: schemas.length - schemaFiles.length,
    schemaFailed: schemaFiles
      .filter((f) => !loaded.has(f.path))
      .map((f) => f.path),
    contractSkipped: specs.length - documents.length,
    contractFailed: documents
      .filter((f) => !loaded.has(f.path))
      .map((f) => f.path),
    pins: npmPins(
      loaded.get("package-lock.json"),
      new Set(facts.packageCalls.map((c) => c.pkg)),
    ),
    lockUnavailable: !!lock && !loaded.has(lock.path),
    eligible: eligible.length,
    unscanned: eligible.length - selected.length,
    failed: selected
      .filter(
        (f) =>
          !loaded.has(f.path) ||
          (pythonUnavailable && f.language === "Python") ||
          (javaUnavailable && f.language === "Java") ||
          (goUnavailable && f.language === "Go") ||
          (csharpUnavailable && f.language === "C#"),
      )
      .map((f) => f.path),
    oversized: snapshot.files.filter(
      (f) =>
        f.size > 131072 &&
        ["TypeScript", "JavaScript", "Python", "Java", "Go", "C#"].includes(
          f.language,
        ),
    ).length,
    skipped: snapshot.skipped,
    lfs: lfs.sort(),
    submodules: snapshot.submodules,
    symlinks: snapshot.symlinks,
    policyExcluded: snapshot.policyExcluded,
    truncated: snapshot.truncated,
  };
}
export type CodeMap = Awaited<ReturnType<typeof scanTree>>;
type Outline = {
  symbols: { name: string; kind: string; line: number }[];
  imports: { specifier: string; line: number }[];
  limited: boolean;
};
function parseTyped(
  language: "Go" | "C#",
  files: { path: string; text: string }[],
) {
  return language === "Go"
    ? runWorker<Parsed[]>("go", { files }, 15000, 256)
    : csharp(files);
}
function runWorker<T>(
  task: "outline" | "code-map" | "go",
  workerData: unknown,
  timeout = 8000,
  memory = 128,
) {
  return new Promise<T>((resolve, reject) => {
    const worker = new Worker(
      new URL("../worker/" + task + ".mjs", import.meta.url),
      {
        workerData,
        execArgv: [],
        resourceLimits: { maxOldGenerationSizeMb: memory, stackSizeMb: 4 },
      },
    );
    const timer = setTimeout(() => {
      reject(Error("parse"));
      void worker.terminate();
    }, timeout);
    worker.once("message", (out) =>
      out.error ? reject(Error("parse")) : resolve(out),
    );
    worker.once("error", () => reject(Error("parse")));
    worker.once("exit", () => {
      clearTimeout(timer);
      reject(Error("parse"));
    });
  });
}
export function registerDiscovery(
  app: FastifyInstance,
  origin: string,
  send: typeof fetch,
  repositoryName: (url: unknown) => string | undefined,
  graphPath?: string,
) {
  const rules = readExclusions();
  const cache = new GraphCache(graphPath, JSON.stringify(rules));
  app.addHook("onClose", async () => cache.close());
  const queue = new ScanQueue();
  app.post("/account/discovery", async (req, res) => {
    if (
      req.headers.origin !== origin ||
      req.headers["content-type"]?.split(";")[0] !== "application/json"
    )
      return res.code(403).send();
    const { url, sha, path, graph, clean } = (req.body ?? {}) as Record<
      string,
      unknown
    >;
    const name = repositoryName(url);
    if (
      !name ||
      (clean !== undefined && (typeof clean !== "boolean" || graph !== true)) ||
      (graph !== undefined && (graph !== true || path !== undefined)) ||
      !id(sha) ||
      (path !== undefined &&
        (typeof path !== "string" || !path.length || path.length > 500))
    )
      return res.code(400).send();
    let release: (() => void) | undefined;
    const disconnect = new AbortController();
    res.raw.once("close", () => disconnect.abort());
    const signal = AbortSignal.any([
      disconnect.signal,
      AbortSignal.timeout(graph ? 120000 : 30000),
    ]);
    try {
      release = await queue.acquire(signal);
      signal.throwIfAborted();
      const get = (suffix: string, limit?: number) =>
        read(send, name + suffix, signal, limit);
      const repo = await get("");
      if (
        repo.private !== false ||
        repo.visibility !== "public" ||
        repo.full_name?.toLowerCase() !== name.toLowerCase()
      ) {
        cache.revoke(repo.id);
        throw Error();
      }
      const commit = await get("/git/commits/" + sha);
      if (commit.sha !== sha || !id(commit.tree?.sha)) throw Error();
      const loadTree = () => publicTree(commit.tree.sha, get, rules, signal);
      const authorize = async () => {
        const fresh = await get("").catch((error) => {
          if (error instanceof Error && error.message === "unavailable")
            cache.revoke(repo.id);
          throw error;
        });
        if (
          fresh.private !== false ||
          fresh.visibility !== "public" ||
          fresh.full_name?.toLowerCase() !== name.toLowerCase() ||
          fresh.id !== repo.id
        ) {
          cache.revoke(repo.id);
          throw Error();
        }
        signal.throwIfAborted();
      };
      if (graph) {
        if (!Number.isSafeInteger(repo.id) || repo.id <= 0) throw Error();
        const stats = { reused: 0 };
        const prior = clean ? undefined : cache.get(repo.id, commit.tree.sha);
        const map =
          prior ??
          (await scanTree(
            await loadTree(),
            name,
            sha,
            send,
            signal,
            repo.id,
            cache,
            stats,
            clean === true,
          ));
        await authorize();
        const saved = !!prior || cache.put(repo.id, commit.tree.sha, map);
        return {
          name,
          sha,
          map,
          repositoryId: repo.id,
          scan: {
            hit: !!prior,
            persistent: saved && cache.persistent,
            reused: stats.reused,
          },
        };
      }
      const snapshot = await loadTree();
      if (path === undefined) {
        const texts = new Map<string, string>();
        const { selected } = metadataFiles(snapshot.files);
        let next = 0;
        async function lane() {
          while (next < selected.length) {
            const f = selected[next++];
            try {
              const bytes = await bounded(
                await send(
                  "https://raw.githubusercontent.com/" +
                    name +
                    "/" +
                    sha +
                    "/" +
                    f.path.split("/").map(encodeURIComponent).join("/"),
                  { redirect: "error", signal },
                ),
                f.size,
              );
              texts.set(f.path, verified(f, bytes));
            } catch (error) {
              if (
                signal.aborted ||
                (error instanceof Error && error.message === "quota")
              ) {
                next = selected.length;
                throw error;
              }
            }
          }
        }
        const lanes = await Promise.allSettled(Array.from({ length: 4 }, lane));
        for (const item of lanes)
          if (item.status === "rejected") throw item.reason;
        const layout = projects(snapshot.files, texts);
        await authorize();
        return { name, sha, ...snapshot, layout };
      }
      const file = snapshot.files.find((f) => f.path === path && f.readable);
      if (!file) return res.code(422).send();
      const blob = await get("/git/blobs/" + file.sha, 110000);
      if (
        blob.sha !== file.sha ||
        blob.size !== file.size ||
        blob.encoding !== "base64" ||
        typeof blob.content !== "string"
      )
        throw Error();
      const source = verified(file, Buffer.from(blob.content, "base64"));
      if (lfsPointer(source)) throw Error("parse");
      if (["Python", "Java", "Go", "C#"].includes(file.language)) {
        const parse = file.language === "Java" ? javaGraph : pythonGraph;
        const group = [{ path, text: source }];
        const facts =
          file.language === "Go" || file.language === "C#"
            ? typedGraph(
                file.language,
                group,
                await parseTyped(file.language, group),
              )
            : await parse(
                [{ path, text: source }],
                snapshot.files.map((f) => f.path),
                true,
              );
        if (facts.invalid.length) throw Error("parse");
        await authorize();
        const symbols = facts.nodes.filter((n) => n.kind !== "file");
        return {
          name,
          sha,
          path,
          symbols: symbols.slice(0, 200),
          imports: facts.imports.slice(0, 150),
          limited:
            !!facts.omitted ||
            symbols.length > 200 ||
            facts.imports.length > 150,
        };
      }
      const outline = await runWorker<Outline>("outline", {
        path,
        text: source,
      });
      const paths = new Set(snapshot.files.map((f) => f.path));
      const imports = outline.imports.map((i) => {
        const base = posix.join(posix.dirname(path), i.specifier);
        const options = /^\.\.?\//.test(i.specifier)
          ? [
              "",
              ".ts",
              ".tsx",
              ".js",
              ".jsx",
              ".mjs",
              ".cjs",
              "/index.ts",
              "/index.tsx",
              "/index.js",
              "/index.jsx",
            ]
              .map((ext) => base + ext)
              .filter((p) => paths.has(p))
          : [];
        return { ...i, candidates: options };
      });
      await authorize();
      return { name, sha, path, ...outline, imports };
    } catch (e) {
      const reason = e instanceof Error ? e.message : "";
      return res
        .code(
          reason === "quota"
            ? 429
            : reason === "size"
              ? 413
              : reason === "parse"
                ? 422
                : 503,
        )
        .send();
    } finally {
      release?.();
    }
  });
  return (id: number) => cache.revoke(id);
}
