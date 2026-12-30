import { posix } from "node:path";
export function readExclusions(value = process.env.REPORBIS_EXCLUDE) {
  if (value === undefined) return [];
  const rules: unknown = JSON.parse(value);
  if (
    !Array.isArray(rules) ||
    rules.length > 64 ||
    rules.some(
      (p) =>
        typeof p !== "string" ||
        p.length > 500 ||
        /[\\*?\x00-\x1f]/.test(p) ||
        p.split("/").some((s) => !s || s === "." || s === ".."),
    )
  )
    throw Error("REPORBIS_EXCLUDE must be a JSON list of relative paths");
  return [...new Set<string>(rules)].sort();
}
export function excluded(path: string, rules: string[]) {
  return rules.some((p) => path === p || path.startsWith(p + "/"));
}
const languages = new Map(
  Object.entries({
    ts: "TypeScript",
    tsx: "TypeScript",
    cts: "TypeScript",
    mts: "TypeScript",
    js: "JavaScript",
    jsx: "JavaScript",
    mjs: "JavaScript",
    cjs: "JavaScript",
    py: "Python",
    go: "Go",
    java: "Java",
    rs: "Rust",
    rb: "Ruby",
    cs: "C#",
    cpp: "C++",
    c: "C",
    php: "PHP",
    swift: "Swift",
    kt: "Kotlin",
    vue: "Vue",
    svelte: "Svelte",
    prisma: "Prisma",
    proto: "Protobuf",
    graphql: "GraphQL",
    gql: "GraphQL",
    scala: "Scala",
    dart: "Dart",
    sh: "Shell",
    ps1: "PowerShell",
    tf: "Terraform",
    yaml: "YAML",
    yml: "YAML",
    json: "JSON",
    html: "HTML",
    lua: "Lua",
    ex: "Elixir",
    fs: "F#",
    gradle: "Gradle",
    toml: "TOML",
    sql: "SQL",
    css: "CSS",
  }),
);
const markers = new Map(
  Object.entries({
    "package.json": "npm package",
    "pnpm-workspace.yaml": "pnpm workspace",
    "nx.json": "Nx",
    "turbo.json": "Turborepo",
    "pyproject.toml": "Python project",
    "go.mod": "Go module",
    "Cargo.toml": "Cargo",
    "pom.xml": "Maven",
    "angular.json": "Angular",
    "go.work": "Go workspace",
    "settings.gradle": "Gradle workspace",
    "settings.gradle.kts": "Gradle workspace",
    "build.gradle": "Gradle project",
    "build.gradle.kts": "Gradle project",
    "requirements.txt": "Python requirements",
    "composer.json": "Composer",
    Gemfile: "Ruby project",
    "mix.exs": "Elixir project",
    "lerna.json": "Lerna",
    "pubspec.yaml": "Dart project",
    Dockerfile: "Docker",
    "manage.py": "Django marker",
    "global.json": ".NET SDK",
    "deno.json": "Deno",
  }),
);
export type FileInfo = {
  path: string;
  sha: string;
  size: number;
  language: string;
  marker: string;
  readable: boolean;
};
export function safePath(path: unknown): path is string {
  return !(
    typeof path !== "string" ||
    path.length > 500 ||
    /[\x00-\x1f\x7f\\\u202a-\u202e\u2066-\u2069]/.test(path) ||
    path.split("/").some((s) => !s || s === "." || s === "..")
  );
}
export function builtInExclusion(path: string) {
  return /(^|\/)(node_modules|vendor|dist|build|coverage|generated|\.git|\.next|__pycache__|target|out|\.venv)(\/|$)|(^|\/)\.env($|\.)|\.min\.(js|css)$|\.generated\.|\.map$/i.test(
    path,
  );
}
export function inventory(
  tree: any,
  exclusions: string[] = [],
  limit = 5000,
  hashLength = 40,
) {
  if (!Array.isArray(tree.tree) || typeof tree.truncated !== "boolean")
    throw Error();
  return inventoryEntries(
    tree.tree,
    exclusions,
    limit,
    hashLength,
    tree.truncated,
  );
}
export function inventoryEntries(
  entries: Iterable<any>,
  exclusions: string[],
  limit: number,
  hashLength: number,
  truncated = false,
) {
  const files: FileInfo[] = [];
  const seen = new Set<string>();
  let symlinks = 0,
    submodules = 0,
    policyExcluded = 0;
  const skipped = { excluded: 0, unsafe: 0, limit: 0 };
  for (const item of entries) {
    if (item?.type === "tree") continue;
    if (item?.type === "commit" && item.mode === "160000") submodules++;
    if (item?.mode === "120000") symlinks++;
    const { path, sha, size, mode, type } = item ?? {};
    if (
      type !== "blob" ||
      !["100644", "100755"].includes(mode) ||
      typeof sha !== "string" ||
      sha.length !== hashLength ||
      !/^[a-f0-9]+$/.test(sha) ||
      !Number.isSafeInteger(size) ||
      size < 0 ||
      !safePath(path) ||
      seen.has(path)
    ) {
      skipped.unsafe++;
      continue;
    }
    seen.add(path);
    if (excluded(path, exclusions)) {
      policyExcluded++;
      skipped.excluded++;
      continue;
    }
    if (builtInExclusion(path)) {
      skipped.excluded++;
      continue;
    }
    if (files.length >= limit) {
      skipped.limit++;
      continue;
    }
    const name = posix.basename(path);
    const language =
      languages.get(posix.extname(name).slice(1).toLowerCase()) ?? "Other";
    const marker =
      markers.get(name) ??
      (/\.(cs|fs|vb)proj$/i.test(name)
        ? ".NET project"
        : /\.slnx?$/i.test(name)
          ? ".NET solution"
          : undefined) ??
      (/^(next|nuxt|vite|svelte)\.config\.[cm]?[jt]s$/.test(name)
        ? name.split(".")[0] + " config"
        : "");
    files.push({
      path,
      sha,
      size,
      language,
      marker,
      readable:
        size <= 65536 &&
        ["JavaScript", "TypeScript", "Python", "Java", "Go", "C#"].includes(
          language,
        ),
    });
  }
  return {
    files,
    skipped,
    truncated,
    symlinks,
    submodules,
    policyExcluded,
  };
}

export function parseLfs(text: string) {
  const m =
    /^version https:\/\/git-lfs\.github\.com\/spec\/v1\r?\noid sha256:([a-f0-9]{64})\r?\nsize ([0-9]+)\r?\n?$/.exec(
      text,
    );
  if (m) return { oid: m[1], size: Number(m[2]) };
}
export function lfsPointer(text: string) {
  return !!parseLfs(text);
}
