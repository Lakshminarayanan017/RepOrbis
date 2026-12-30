import { inventory, excluded } from "../worker/inventory.ts";

type Get = (suffix: string, limit?: number) => Promise<any>;
const oid = /^[a-f0-9]{40}$/;
// A recursive listing can be cut off mid-directory. Rebuild from the immutable
// root, never append the fallback to an incomplete predecessor.
export async function publicTree(
  root: string,
  get: Get,
  rules: string[],
  signal: AbortSignal,
) {
  let partial: ReturnType<typeof inventory> | undefined;
  try {
    const tree = await get("/git/trees/" + root + "?recursive=1", 8_000_000);
    if (tree.sha !== root) throw Error("tree identity");
    const result = inventory(tree, rules, 25000);
    if (!result.truncated) return { ...result, recovery: "none" as const };
    partial = result;
  } catch (e) {
    if (!(e instanceof Error && e.message === "size")) throw e;
  }
  const entries = [],
    pending = [{ sha: root, prefix: "" }],
    cache = new Map<string, any[]>();
  let budget = 24_000_000,
    skippedDirs = 0;
  try {
    for (let i = 0; i < pending.length; i++) {
      signal.throwIfAborted();
      const { sha, prefix } = pending[i];
      let list = cache.get(sha);
      if (!list) {
        if (cache.size >= 32 || budget <= 0) throw Error("limit");
        const tree = await get(
          "/git/trees/" + sha,
          Math.min(budget, 8_000_000),
        );
        if (
          tree.sha !== sha ||
          tree.truncated !== false ||
          !Array.isArray(tree.tree)
        )
          throw Error("incomplete");
        budget -= Buffer.byteLength(JSON.stringify(tree));
        list = tree.tree as any[];
        cache.set(sha, list);
      }
      const seen = new Set<string>();
      for (const e of list) {
        if (
          typeof e?.path !== "string" ||
          !e.path ||
          e.path === "." ||
          e.path === ".." ||
          /[/\\\x00-\x1f]/.test(e.path) ||
          seen.has(e.path)
        )
          throw Error("path");
        seen.add(e.path);
        const path = prefix + e.path;
        if (
          path.length > 500 ||
          entries.length >= 50000 ||
          pending.length > 2048
        )
          throw Error("limit");
        if (e.type === "tree") {
          if (
            e.mode !== "040000" ||
            typeof e.sha !== "string" ||
            !oid.test(e.sha)
          )
            throw Error("directory");
          if (
            excluded(path, rules) ||
            /^(node_modules|vendor|dist|build|coverage|generated|\.git|\.next|__pycache__|target|out|\.venv)$/i.test(
              e.path,
            )
          ) {
            skippedDirs++;
            continue;
          }
          pending.push({ sha: e.sha, prefix: path + "/" });
        } else entries.push({ ...e, path });
      }
    }
    return {
      ...inventory({ tree: entries, truncated: false }, rules, 25000),
      recovery: "recovered" as const,
      skippedDirs,
    };
  } catch (e) {
    signal.throwIfAborted();
    if (!partial || (e instanceof Error && e.message === "quota")) throw e;
    return { ...partial, recovery: "incomplete" as const };
  }
}
