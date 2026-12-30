import { readExclusions, excluded } from "../worker/inventory.ts";
import type { FastifyInstance } from "fastify";
import { bounded, registerDiscovery } from "./discovery.ts";
import { manifestEvidence, compatibility } from "./package-evidence.ts";

export function repositoryName(input: unknown) {
  if (typeof input !== "string") return;
  const match =
    /^https:\/\/github\.com\/([a-z0-9-]{1,39})\/([a-z0-9._-]{1,104})\/?$/i.exec(
      input.trim(),
    );
  if (!match) return;
  const repo = match[2].replace(/\.git$/i, "");
  if (!repo || repo === "." || repo === ".." || repo.length > 100) return;
  return match[1] + "/" + repo;
}
export function publicAnalysis(
  app: FastifyInstance,
  origin: string,
  send: typeof fetch,
  graphPath?: string,
) {
  const rules = readExclusions();
  async function get(path: string, signal: AbortSignal, optional = false) {
    const r = await send("https://api.github.com/repos/" + path, {
      headers: { Accept: "application/vnd.github+json" },
      redirect: "error",
      signal,
    });
    if (optional && r.status === 404) return null;
    if (!r.ok)
      throw Error(
        r.status === 429 || r.status === 403 ? "quota" : "unavailable",
      );
    return JSON.parse((await bounded(r, 512000)).toString("utf8"));
  }
  async function inspect(name: string, signal: AbortSignal) {
    const repo = await get(name, signal);
    if (
      repo.private !== false ||
      repo.visibility !== "public" ||
      repo.full_name?.toLowerCase() !== name.toLowerCase()
    ) {
      revoke(repo.id);
      throw Error();
    }
    const base = {
      name,
      repositoryId:
        Number.isSafeInteger(repo.id) && repo.id > 0 ? repo.id : undefined,
      language: typeof repo.language === "string" ? repo.language : "Unknown",
      packageName: "",
      dependencies: [] as string[],
      evidence: undefined as ReturnType<typeof manifestEvidence> | undefined,
      sha: "",
      status: "Empty repository",
    };
    async function authorize() {
      const fresh = await get(name, signal).catch((error) => {
        if (error instanceof Error && error.message === "unavailable")
          revoke(repo.id);
        throw error;
      });
      if (
        fresh.id !== repo.id ||
        fresh.private !== false ||
        fresh.visibility !== "public" ||
        fresh.full_name?.toLowerCase() !== name.toLowerCase()
      ) {
        revoke(repo.id);
        throw Error();
      }
    }
    if (!repo.default_branch) {
      await authorize();
      return base;
    }
    const commits = await get(name + "/commits?per_page=1", signal);
    const sha = commits[0]?.sha;
    if (!/^[0-9a-f]{40}$/.test(sha)) {
      await authorize();
      return base;
    }
    base.sha = sha;
    if (excluded("package.json", rules)) {
      await authorize();
      return { ...base, status: "Root manifest excluded" };
    }
    const file = await get(
      name + "/contents/package.json?ref=" + sha,
      signal,
      true,
    );
    await authorize();
    if (!file) return { ...base, status: "No root package.json" };
    if (
      file.type !== "file" ||
      file.encoding !== "base64" ||
      typeof file.content !== "string" ||
      file.content.length > 180000
    )
      return { ...base, status: "Unsupported manifest" };
    let pkg;
    try {
      pkg = JSON.parse(Buffer.from(file.content, "base64").toString("utf8"));
    } catch {
      return { ...base, status: "Invalid manifest" };
    }
    const valid = (v: unknown): v is string =>
      typeof v === "string" &&
      v.length <= 214 &&
      /^(?:@[\w.-]+\/)?[\w.-]+$/.test(v);
    if (valid(pkg?.name)) base.packageName = pkg.name;
    if (
      pkg?.dependencies &&
      typeof pkg.dependencies === "object" &&
      !Array.isArray(pkg.dependencies)
    )
      base.dependencies = Object.keys(pkg.dependencies).filter(valid).sort();
    base.evidence = manifestEvidence(pkg, base.dependencies);
    return { ...base, status: "Root manifest read" };
  }
  const revoke = registerDiscovery(
    app,
    origin,
    send,
    repositoryName,
    graphPath,
  );
  let running = false;
  app.post("/account/public-analysis", async (req, res) => {
    if (
      req.headers.origin !== origin ||
      req.headers["content-type"]?.split(";")[0] !== "application/json"
    )
      return res.code(403).send();
    const urls = (req.body as { urls?: unknown })?.urls;
    if (!Array.isArray(urls) || !urls.length || urls.length > 12)
      return res.code(400).send();
    const names = urls.map(repositoryName);
    if (
      !names.every((n): n is string => !!n) ||
      new Set(names.map((n) => n.toLowerCase())).size !== names.length
    )
      return res.code(400).send();
    if (running) return res.code(429).send();
    running = true;
    try {
      const signal = AbortSignal.timeout(45000);
      const results: Awaited<ReturnType<typeof inspect>>[] = [];
      for (const name of names) {
        try {
          results.push(await inspect(name, signal));
        } catch (e) {
          if (signal.aborted || (e instanceof Error && e.message === "quota"))
            return res.code(503).send({ error: "retry_later" });
          results.push({
            name,
            repositoryId: undefined,
            status:
              e instanceof Error &&
              (e.cause as { code?: string } | undefined)?.code === "EACCES"
                ? "Server network access to GitHub denied"
                : "Public access or revision unavailable",
            evidence: undefined,
            sha: "",
            language: "",
            dependencies: [],
            packageName: "",
          });
        }
      }
      const edges = results.flatMap((a) =>
        a.dependencies.flatMap((pkg) => {
          const targets = results.filter(
            (b) => b !== a && b.packageName === pkg,
          );
          return targets.map((b) => ({
            from: a.name,
            to: b.name,
            pkg,
            ambiguous: targets.length > 1,
            compatibility: compatibility(
              b.evidence?.version,
              a.evidence?.ranges[pkg],
            ),
          }));
        }),
      );
      return { results, edges };
    } finally {
      running = false;
    }
  });
}
