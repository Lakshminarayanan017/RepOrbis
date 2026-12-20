import { execFileSync } from "node:child_process";
import { realpathSync, lstatSync } from "node:fs";
import { join } from "node:path";
import { hash, type Evidence } from "../worker/index.ts";

export type Selection = { id: string; root: string; pin?: string };
export type Inventory = {
  id: string;
  commit: string;
  files: number;
  stack: Record<string, number>;
  skipped: number;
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
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([k]) => !k.toUpperCase().startsWith("GIT_"),
  ),
);
Object.assign(env, {
  GIT_TERMINAL_PROMPT: "0",
  GIT_NO_LAZY_FETCH: "1",
  GIT_ALLOW_PROTOCOL: "",
  GIT_OPTIONAL_LOCKS: "0",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
});
export function pin({ id, root, pin }: Selection) {
  if (!/^[a-z][a-z0-9_-]{0,39}$/.test(id))
    throw Error("Use a lowercase repository alias");
  const cwd = realpathSync(root);
  if (!lstatSync(join(cwd, ".git")).isDirectory())
    throw Error("Select a normal Git repository root");
  const git = (args: string[], input?: string) =>
    execFileSync(
      "git",
      ["--no-replace-objects", "-c", "core.fsmonitor=false", ...args],
      {
        cwd,
        env,
        timeout: 15000,
        maxBuffer: 8 * 1024 * 1024,
        input,
        windowsHide: true,
      },
    );
  if (pin && !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(pin))
    throw Error("Pin must be a full commit ID");
  const commit = git(["rev-parse", "--verify", (pin || "HEAD") + "^{commit}"])
    .toString()
    .trim();
  if (
    !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit) ||
    (pin && pin !== commit)
  )
    throw Error("Pin mismatch");
  return { id, cwd, commit, git };
}
export function inventory(
  { id, commit, git }: ReturnType<typeof pin>,
  sources: Map<string, Evidence>,
) {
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
    dependencies: {},
  };
  const selected: { path: string; oid: string; size: number }[] = [];
  for (const row of rows) {
    const split = row.indexOf("\t"),
      path = row.slice(split + 1);
    const [mode, type, oid, length] = row.slice(0, split).split(/\s+/);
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
    if (selected.length > 201)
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
    const excerpt = new TextDecoder("utf-8", { fatal: true }).decode(
      data.subarray(end + 1, end + 1 + size),
    );
    start = end + size + 2;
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
  return info;
}
