import type { authority } from "./access.ts";

type Team = { id: string; parents: string[]; repos: string[] };
type User = { id: string; teams: string[] };
type Directory = {
  tenant: string;
  complete: true;
  teams: Team[];
  users: User[];
};
type Access = ReturnType<typeof authority>;

function names(values: string[]) {
  if (
    !Array.isArray(values) ||
    values.some((v) => typeof v !== "string" || !v.trim() || v.length > 256) ||
    new Set(values).size !== values.length
  )
    throw Error("Invalid directory identifiers");
  return values;
}

// A parent team's grants descend to members of its child teams.
// Only explicit user rows can become readers. No directory entry can mint a worker.
function readers(data: Directory, tenant: string) {
  if (
    !data ||
    data.complete !== true ||
    data.tenant !== tenant ||
    !Array.isArray(data.teams) ||
    !Array.isArray(data.users)
  )
    throw Error("Incomplete directory");
  names(data.teams.map((t) => t.id));
  names(data.users.map((u) => u.id));
  const teams = new Map(data.teams.map((t) => [t.id, t]));
  const seen = new Set<string>(),
    resolved = new Map<string, Set<string>>();
  function grants(id: string): Set<string> {
    const cached = resolved.get(id);
    if (cached) return cached;
    const team = teams.get(id);
    if (!team || seen.has(id)) throw Error("Unknown or circular team");
    seen.add(id);
    const repos = new Set(names(team.repos));
    for (const parent of names(team.parents))
      for (const repo of grants(parent)) repos.add(repo);
    seen.delete(id);
    resolved.set(id, repos);
    return repos;
  }
  for (const id of teams.keys()) grants(id);
  const members: Record<string, { role: "reader"; repos: string[] }> =
    Object.create(null);
  for (const user of data.users) {
    const repos = new Set<string>();
    for (const team of names(user.teams))
      for (const repo of grants(team)) repos.add(repo);
    if (repos.size)
      members[user.id] = { role: "reader", repos: [...repos].sort() };
  }
  return members;
}

// Trusted scheduler assigns a strictly increasing epoch before each fetch.
// Superseded responses cannot overwrite newer grants or restore a tombstone.
export async function syncDirectory(
  access: Access,
  tenant: string,
  epoch: number,
  until: number,
  fetchSnapshot: (signal: AbortSignal) => Promise<Directory>,
  timeoutMs = 5000,
) {
  if (
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 60000 ||
    !Number.isSafeInteger(until) ||
    !Number.isSafeInteger(epoch) ||
    epoch < 1 ||
    !tenant
  )
    throw Error("Invalid sync configuration");
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let members: ReturnType<typeof readers>;
  try {
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(Error("Directory timeout"));
      }, timeoutMs);
    });
    members = readers(
      await Promise.race([fetchSnapshot(controller.signal), deadline]),
      tenant,
    );
  } catch {
    access.applyDirectory({
      tenant,
      epoch,
      until,
      state: "offline",
      members: {},
    });
    throw Error("Directory unavailable. Access suspended");
  } finally {
    clearTimeout(timer);
  }
  access.applyDirectory({ tenant, epoch, until, state: "active", members });
}
