import { pin, type Selection, scopedRules } from "./git.ts";
import { safePath, builtInExclusion } from "../worker/inventory.ts";

export type Mapping = { parent: string; path: string };
export function selections(args: string[], resume = false) {
  const roots = new Map<string, Selection>(),
    bindings = new Map<string, Mapping>();
  for (const arg of args) {
    if (arg === "--lfs") continue;
    if (arg.startsWith("--module=")) {
      const m =
        /^--module=([a-z][a-z0-9_-]{0,39}):([a-z][a-z0-9_-]{0,39}):([^:\\]+)$/.exec(
          arg,
        );
      if (!m || m[1] === m[2] || bindings.has(m[1]))
        throw Error("Use --module=child:parent:relative/path once per child");
      bindings.set(m[1], { parent: m[2], path: m[3] });
      continue;
    }
    const m =
      /^([a-z][a-z0-9_-]{0,39})(?:@([a-f0-9]{40}|[a-f0-9]{64}|refs\/(?:heads|tags)\/[a-zA-Z0-9._/-]+))?=(.+)$/.exec(
        arg,
      );
    if (!m || roots.has(m[1]) || (resume && m[2]))
      throw Error(
        "Use distinct alias=path arguments. Resume uses the saved pin.",
      );
    roots.set(m[1], {
      id: m[1],
      root: m[3],
      pin: m[2],
      lfs: args.includes("--lfs"),
    });
  }
  if (!roots.size) throw Error("Select a local repository");
  const locations = new Set<string>();
  for (const [child, { parent, path }] of bindings) {
    if (!roots.has(child) || !roots.has(parent) || roots.get(child)?.pin)
      throw Error("Select both checkouts and pin only the top-level parent");
    if (!safePath(path) || builtInExclusion(path))
      throw Error("Invalid or excluded submodule path");
    const key = parent + ":" + path;
    if (locations.has(key)) throw Error("Duplicate submodule mapping");
    locations.add(key);
  }
  const depth = (id: string) => {
    const visited = new Set<string>();
    while (bindings.has(id)) {
      if (visited.has(id)) throw Error("Cyclic submodule mapping");
      visited.add(id);
      if (visited.size > 12) throw Error("Submodule depth exceeds 12");
      id = bindings.get(id)!.parent;
    }
    return visited.size;
  };
  const levels = new Map([...roots.keys()].map((id) => [id, depth(id)]));
  const ordered = [...roots.values()].sort(
    (a, b) => levels.get(a.id)! - levels.get(b.id)!,
  );
  return { ordered, bindings };
}

// The supervisor retains the verified chain for subsequent child workers.
// Only relative mount metadata is included in the published result.
export function mounted(
  child: Selection,
  binding: Mapping,
  parent: Selection,
): Selection {
  if (binding.parent !== parent.id || !parent.pin)
    throw Error("Missing pinned parent");
  const mount = {
    ...binding,
    parentCommit: parent.pin,
    ...(parent.mount
      ? { ancestors: [parent.mount.path, ...(parent.mount.ancestors ?? [])] }
      : {}),
  };
  return { ...child, mount, owner: parent };
}
// Read the gitlink object ID at the exact parent revision. The checkout
// location is always supplied independently by the operator.
export function bindModule(
  child: Selection,
  binding: Mapping,
  parent: Selection,
) {
  if (binding.parent !== parent.id || !parent.pin)
    throw Error("Missing pinned parent");
  const repo = pin(parent);
  const linked = mounted(child, binding, { ...parent, pin: repo.commit });
  scopedRules(linked.mount);
  const path = binding.path;
  if (!safePath(path) || builtInExclusion(path))
    throw Error("Invalid or excluded submodule path");
  const result = repo
    .git(["ls-tree", "-z", repo.commit, "--", ":(literal)" + path])
    .toString("utf8");
  const m = /^160000 commit ([a-f0-9]{40}|[a-f0-9]{64})\t([^\0]+)\0$/.exec(
    result,
  );
  if (!m || m[2] !== path)
    throw Error("No matching gitlink at the parent commit");
  return { ...linked, pin: m[1] };
}
