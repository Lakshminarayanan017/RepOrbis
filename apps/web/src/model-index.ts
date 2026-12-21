import type { WorkspaceGraph } from "./workspace-graph";
type Model = WorkspaceGraph["models"][number];
function delegate(model: Model) {
  return model.name[0].toLowerCase() + model.name.slice(1);
}
export function modelIndex(g: WorkspaceGraph) {
  const unique = new Map<string, Model | null>();
  const key = (repo: string, name: string) => repo + "\0" + name;
  const sites = new Map<Model, WorkspaceGraph["database"]>();
  for (const m of g.models) {
    const id = key(m.repo.name, delegate(m));
    unique.set(
      id,
      unique.has(id) || g.incompleteSchemas.has(m.repo.name) ? null : m,
    );
    sites.set(m, []);
  }
  let unmatched = 0;
  for (const site of g.database) {
    const m = unique.get(key(g.nodes[site.caller].repo.name, site.model));
    if (m) sites.get(m)!.push(site);
    else unmatched++;
  }
  function inspect(m: Model) {
    const related = new Map(
      g.models
        .filter((x) => x.repo === m.repo && x.file === m.file)
        .map((x) => [x.name, x]),
    );
    return {
      withheld: !unique.get(key(m.repo.name, delegate(m))),
      fields: m.fields.map((f) => ({ ...f, target: related.get(f.type) })),
      peers: m.table
        ? g.models.filter((x) => x.repo !== m.repo && x.table === m.table)
        : [],
      sites: sites.get(m)!,
    };
  }
  return { inspect, unmatched };
}
