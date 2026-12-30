import { runtimeEnvironment } from "./supervisor.ts";
import { createHash } from "node:crypto";
import { localObjects } from "./objects.ts";
import { lfsPointer, excluded, readExclusions } from "../worker/inventory.ts";
import { execFileSync } from "node:child_process";
import { realpathSync, lstatSync, readFileSync } from "node:fs";
import { join, resolve, relative, isAbsolute, sep } from "node:path";
import { hash, type Evidence } from "../worker/index.ts";

export type Selection = {
  id: string;
  root: string;
  pin?: string;
  lfs?: boolean;
  owner?: Selection;
  mount?: {
    parent: string;
    path: string;
    parentCommit: string;
    ancestors?: string[];
  };
};
export type Inventory = {
  id: string;
  commit: string;
  files: number;
  stack: Record<string, number>;
  skipped: number;
  mount?: Selection["mount"];
  lfsVerified: number;
  lfsSkipped: number;
  packageName?: string;
  version?: string;
  entry?: string;
  dependencies: Record<string, string>;
};
const stacks = new Map(
  Object.entries({
    ts: "TypeScript",
    tsx: "TSX",
    js: "JavaScript",
    jsx: "JSX",
    py: "Python",
    go: "Go",
    rs: "Rust",
    java: "Java",
    kt: "Kotlin",
    cs: "C#",
    rb: "Ruby",
    php: "PHP",
    cpp: "C++",
    proto: "Protobuf",
    graphql: "GraphQL",
  }),
);
const env = runtimeEnvironment();
Object.assign(env, {
  GIT_TERMINAL_PROMPT: "0",
  GIT_NO_LAZY_FETCH: "1",
  GIT_ALLOW_PROTOCOL: "",
  GIT_OPTIONAL_LOCKS: "0",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
});
export function scopedRules(mount?: Selection["mount"]) {
  const rules = readExclusions();
  if (!mount) return rules;
  const scoped = new Set(rules);
  let prefix = mount.path;
  for (const path of [undefined, ...(mount.ancestors ?? [])]) {
    if (path) prefix = path + "/" + prefix;
    if (excluded(prefix, rules)) throw Error("Submodule excluded by policy");
    for (const rule of rules)
      if (rule.startsWith(prefix + "/"))
        scoped.add(rule.slice(prefix.length + 1));
  }
  return [...scoped].sort();
}
function gitDirectory(
  cwd: string,
  owner?: Selection,
  mount?: Selection["mount"],
): string {
  const marker = join(cwd, ".git");
  const st = lstatSync(marker);
  if (st.isDirectory() && !st.isSymbolicLink()) return marker;
  if (
    !mount ||
    !owner ||
    !st.isFile() ||
    st.size > 4096 ||
    relative(realpathSync(owner.root), cwd).split(sep).join("/") !== mount.path
  )
    throw Error("Select a normal Git repository root");
  const target = /^gitdir: ([^\r\n\x00]+)\r?\n?$/.exec(
    readFileSync(marker, "utf8"),
  )?.[1];
  if (!target) throw Error("Missing module Git directory");
  const directory = resolve(cwd, target);
  const parent = join(
    gitDirectory(realpathSync(owner.root), owner.owner, owner.mount),
    "modules",
  );
  const inside = relative(parent, directory);
  if (
    !inside ||
    isAbsolute(inside) ||
    inside.split(sep)[0] === ".." ||
    realpathSync(directory) !== directory ||
    !lstatSync(directory).isDirectory()
  )
    throw Error("Module Git directory outside parent");
  return directory;
}
export function pin({ id, root, pin, lfs, mount, owner }: Selection) {
  if (!/^[a-z][a-z0-9_-]{0,39}$/.test(id))
    throw Error("Use a lowercase repository alias");
  const cwd = realpathSync(root);
  const gitDir = gitDirectory(cwd, owner, mount);
  const git = (args: string[], input?: string) =>
    execFileSync(
      "git",
      [
        "--no-replace-objects",
        "--git-dir=" + gitDir,
        "--work-tree=" + cwd,
        "-c",
        "core.fsmonitor=false",
        ...args,
      ],
      {
        cwd,
        env,
        timeout: 15000,
        maxBuffer:
          (args[0] === "ls-tree" && args[1] === "-rz" ? 32 : 8) * 1024 * 1024,
        input,
        windowsHide: true,
      },
    );
  const ref = pin && /^refs\/(heads|tags)\/[a-zA-Z0-9._/-]+$/.test(pin);
  if (ref) git(["check-ref-format", pin!]);
  if (pin && !ref && !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(pin))
    throw Error("Pin must be a full commit ID, branch ref or tag ref");
  const commit = git(["rev-parse", "--verify", (pin || "HEAD") + "^{commit}"])
    .toString()
    .trim();
  if (
    !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit) ||
    (pin && !ref && pin !== commit)
  )
    throw Error("Pin mismatch");
  return { id, cwd, commit, git, lfs, mount, gitDir };
}
export function inventory(
  { id, commit, git, lfs, mount, gitDir }: ReturnType<typeof pin>,
  sources: Map<string, Evidence>,
) {
  const rules = scopedRules(mount);
  const readObject = localObjects(gitDir);
  const rows = git(["ls-tree", "-rlz", commit])
    .toString()
    .split("\0")
    .filter(Boolean);
  const info: Inventory = {
    id,
    commit,
    files: rows.length,
    stack: {},
    skipped: 0,
    ...(mount ? { mount } : {}),
    lfsVerified: 0,
    lfsSkipped: 0,
    dependencies: {},
  };
  const selected: { path: string; oid: string; size: number }[] = [];
  for (const row of rows) {
    const split = row.indexOf("\t"),
      path = row.slice(split + 1);
    const [mode, type, oid, length] = row.slice(0, split).split(/\s+/);
    if (excluded(path, rules)) {
      info.skipped++;
      continue;
    }
    const ext = path.split(".").pop()!;
    const language = stacks.get(ext);
    if (language) info.stack[language] = (info.stack[language] ?? 0) + 1;
    const manifest = path === "package.json";
    if (
      type !== "blob" ||
      !["100644", "100755"].includes(mode) ||
      (!manifest &&
        (!/^([\w-]+\/)*[\w.-]+\.ts$/.test(path) ||
          /(^|\/)(node_modules|dist|vendor|coverage|build)\//.test(path) ||
          path.endsWith(".d.ts"))) ||
      Number(length) > (manifest ? 131072 : 8192)
    ) {
      info.skipped++;
      continue;
    }
    selected.push({ path, oid, size: Number(length) });
    if (
      selected.length >
      200 + Number(selected.some((f) => f.path === "package.json"))
    )
      throw Error("More than 200 small TypeScript files per repository");
  }
  if (!selected.length) return info;
  const data = git(
    ["cat-file", "--batch"],
    selected.map((f) => f.oid + "\n").join(""),
  );
  let start = 0;
  for (const { path, oid, size } of selected) {
    const end = data.indexOf(10, start);
    if (
      data.subarray(start, end).toString() !== oid + " blob " + size ||
      data[end + size + 1] !== 10
    )
      throw Error("Incomplete Git object");
    const body = data.subarray(end + 1, end + 1 + size);
    if (
      createHash(oid.length === 40 ? "sha1" : "sha256")
        .update("blob " + size + "\0")
        .update(body)
        .digest("hex") !== oid
    )
      throw Error("Git object mismatch");
    let excerpt = new TextDecoder("utf-8", { fatal: true }).decode(body);
    start = end + size + 2;
    if (lfsPointer(excerpt)) {
      const result = lfs
        ? readObject(excerpt, path === "package.json" ? 131072 : 8192)
        : undefined;
      if (result?.status !== "verified") {
        info.skipped++;
        info.lfsSkipped++;
        continue;
      }
      excerpt = new TextDecoder("utf-8", { fatal: true }).decode(result.bytes);
      info.lfsVerified++;
    }
    if (path === "package.json") {
      let pkg;
      try {
        pkg = JSON.parse(excerpt);
      } catch {
        throw Error("Invalid package.json in " + id);
      }
      if (typeof pkg?.name === "string") info.packageName = pkg.name;
      if (typeof pkg?.version === "string") info.version = pkg.version;
      const entry = pkg?.types ?? pkg?.typings ?? pkg?.main;
      if (typeof entry === "string" && !pkg?.exports)
        info.entry = entry.replace(/^\.\//, "");
      for (const [name, range] of Object.entries(pkg?.dependencies ?? {}))
        if (
          typeof range === "string" &&
          /^(?:@[\w.-]+\/)?[\w.-]+$/.test(name) &&
          name !== "__proto__"
        )
          info.dependencies[name] = range;
      continue;
    }
    if (excerpt.includes("\0") || /^\s*\/\/\/\s*<reference/m.test(excerpt)) {
      info.skipped++;
      continue;
    }
    sources.set("/" + id + "/" + path, {
      repository: id,
      commit,
      path,
      excerpt,
      id: hash([id, commit, path]),
      firstLine: 1,
      lastLine: excerpt.split(/\r?\n/).length,
    });
  }
  if (start !== data.length) throw Error("Unexpected batch data");
  return info;
}
