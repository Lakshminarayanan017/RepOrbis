import { posix } from "node:path";
import { parseDocument } from "yaml";
import type { FileInfo } from "./inventory.ts";

const dependencies = new Map(
  Object.entries({
    react: "React",
    vue: "Vue",
    express: "Express",
    next: "Next.js",
    "@angular/core": "Angular",
    fastify: "Fastify",
    "@nestjs/core": "NestJS",
    svelte: "Svelte",
    nuxt: "Nuxt",
    koa: "Koa",
    "react-native": "React Native",
    "@prisma/client": "Prisma",
    vite: "Vite",
  }),
);
const manifest =
  /(^|\/)(package\.json|pnpm-workspace\.yaml|go\.work|requirements\.txt|pyproject\.toml|pom\.xml|settings\.gradle(?:\.kts)?|[^/]+\.(?:csproj|sln))$/;
export function metadataFiles(files: FileInfo[]) {
  const candidates = files
    .filter((f) => manifest.test(f.path))
    .sort(
      (a, b) =>
        a.path.split("/").length - b.path.split("/").length ||
        (a.path < b.path ? -1 : 1),
    );
  let budget = 1024 * 1024;
  const selected = candidates
    .filter((f) => {
      if (f.size > 65536 || f.size > budget) return false;
      budget -= f.size;
      return true;
    })
    .slice(0, 64);
  return { selected, skipped: candidates.length - selected.length };
}
// Resolve only literal paths. Reject a whole settings file on dynamic logic
// or custom directory mappings instead of inventing partial memberships.
function gradlePaths(text: string) {
  const paths: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const raw = line.trim().replace(/;$/, "");
    if (
      !raw ||
      raw.startsWith("//") ||
      /^rootProject\.name\s*=\s*(["'])[\w .-]+\1$/.test(raw)
    )
      continue;
    const call = /^include(?:\s*\((.*)\)|\s+(.+))$/.exec(raw);
    if (!call) throw Error();
    for (const arg of (call[1] ?? call[2]).split(",")) {
      const path = /^(["']):?([\w.-]+(?::[\w.-]+)*)\1$/.exec(arg.trim());
      if (!path || paths.length >= 64) throw Error();
      paths.push(path[2].replaceAll(":", "/"));
    }
  }
  return paths;
}
function pattern(raw: unknown, packages: boolean) {
  if (typeof raw !== "string" || raw.length > 200) throw Error();
  const negative = raw.startsWith("!");
  const parts = raw
    .slice(negative ? 1 : 0)
    .replace(/^\.\//, "")
    .replace(/\/$/, "")
    .split("/");
  if (
    parts.length > 20 ||
    parts.some(
      (x) =>
        !x ||
        x === "." ||
        x === ".." ||
        (!/^[\w.@ -]+$/.test(x) &&
          x !== "*" &&
          x !== "**" &&
          !(packages && /^[\w.@ -]*\*[\w.@ -]*$/.test(x))),
    )
  )
    throw Error();
  return { negative, parts };
}
function matches(parts: string[], path: string[]) {
  let indices = new Set([0]);
  for (const token of parts) {
    const next = new Set<number>();
    if (token === "**") {
      for (let i = Math.min(...indices); i <= path.length; i++) next.add(i);
    } else {
      const [prefix, suffix] = token.split("*");
      for (const i of indices) {
        const segment = path[i];
        if (segment === undefined) continue;
        if (
          suffix === undefined
            ? token === segment
            : segment.length >= prefix.length + suffix.length &&
              segment.startsWith(prefix) &&
              segment.endsWith(suffix)
        )
          next.add(i + 1);
      }
    }
    indices = next;
    if (!indices.size) return false;
  }
  return indices.has(path.length);
}
export function projects(files: FileInfo[], texts: Map<string, string>) {
  const roots = new Map<
    string,
    {
      path: string;
      markers: string[];
      frameworks: string[];
      memberships: string[];
      name?: string;
    }
  >();
  for (const f of files) {
    if (!f.marker) continue;
    const path = posix.dirname(f.path);
    const row = roots.get(path) ?? {
      path,
      markers: [],
      frameworks: [],
      memberships: [],
    };
    if (!row.markers.includes(f.marker)) row.markers.push(f.marker);
    roots.set(path, row);
  }
  const gaps: string[] = [];
  const dotnet = new Set(
    files.filter((f) => f.marker === ".NET project").map((f) => f.path),
  );
  const work: {
    root: string;
    source: string;
    patterns: ReturnType<typeof pattern>[];
    marker: string;
  }[] = [];
  const { selected, skipped } = metadataFiles(files);
  for (const f of selected) {
    const root = posix.dirname(f.path),
      row = roots.get(root),
      text = texts.get(f.path);
    if (!row || text === undefined) {
      gaps.push(f.path);
      continue;
    }
    try {
      const file = posix.basename(f.path);
      let rules: unknown;
      if (file === "package.json") {
        const pkg = JSON.parse(text);
        if (!pkg || typeof pkg !== "object" || Array.isArray(pkg))
          throw Error();
        if (
          typeof pkg.name === "string" &&
          /^(?:@[\w.-]+\/)?[\w.-]{1,180}$/.test(pkg.name)
        )
          row.name = pkg.name;
        for (const [key, label] of dependencies)
          if (
            [pkg.dependencies, pkg.devDependencies, pkg.peerDependencies].some(
              (x) => x && Object.hasOwn(x, key),
            )
          )
            row.frameworks.push(label);
        if (pkg.workspaces !== undefined) {
          rules = Array.isArray(pkg.workspaces)
            ? pkg.workspaces
            : pkg.workspaces?.packages;
          if (rules === undefined) throw Error();
        }
      } else if (file === "pnpm-workspace.yaml") {
        const doc = parseDocument(text, { schema: "failsafe", strict: true });
        if (doc.errors.length || doc.warnings.length) throw Error();
        rules = doc.toJS({ maxAliasCount: 0 })?.packages;
        if (rules === undefined) throw Error();
      } else if (file === "settings.gradle" || file === "settings.gradle.kts") {
        rules = gradlePaths(text);
      } else if (file.endsWith(".sln")) {
        const members = new Set<string>();
        for (const line of text.split(/\r?\n/)) {
          if (!/^\s*Project\s*\(/.test(line)) continue;
          const match =
            /^\s*Project\("[^"]+"\)\s*=\s*"[^"]+"\s*,\s*"([^"]+)"\s*,\s*"[^"]+"\s*$/.exec(
              line,
            );
          if (!match) throw Error();
          if (!/\.(cs|fs|vb)proj$/i.test(match[1])) continue;
          const path = match[1].replaceAll("\\", "/").replace(/^\.\//, "");
          if (
            !path ||
            path.split("/").some((s) => !s || s === "." || s === "..") ||
            !dotnet.has(posix.join(root, path))
          )
            throw Error();
          const member = posix.dirname(posix.join(root, path));
          if (member !== root) members.add(member);
          if (members.size > 64) throw Error();
        }
        for (const member of members)
          roots.get(member)!.memberships.push(f.path);
      } else if (file === "go.work") {
        const paths = [];
        let group = false;
        for (const line of text.split(/\r?\n/)) {
          const raw = line.split("//")[0].trim();
          if (!raw) continue;
          if (/^use\s*\($/.test(raw)) {
            group = true;
            continue;
          }
          if (raw === ")") {
            group = false;
            continue;
          }
          if (group || raw.startsWith("use "))
            paths.push(raw.replace(/^use\s+/, ""));
        }
        if (group || paths.some((p) => p.includes("*"))) throw Error();
        rules = paths.filter((p) => p !== "." && p !== "./");
      } else if (file === "pom.xml") {
        const xml = text.replace(/<!--[\s\S]*?-->/g, "");
        if (/<modules(?:\s|>)/.test(xml)) {
          const block = xml.match(/<modules\s*>([\s\S]*?)<\/modules>/);
          if (!block || /<profiles\b/.test(xml)) throw Error();
          rules = [...block[1].matchAll(/<module\s*>([^<>]+)<\/module>/g)].map(
            (m) => m[1].trim(),
          );
          if (!(rules as string[]).length) throw Error();
        }
        if (/<artifactId>\s*spring-boot[-\w]*\s*<\/artifactId>/.test(xml))
          row.frameworks.push("Spring Boot");
      } else if (
        file.endsWith(".csproj") &&
        /Sdk\s*=\s*["']Microsoft\.NET\.Sdk\.Web["']/.test(text)
      )
        row.frameworks.push("ASP.NET Core");
      else if (file === "requirements.txt" || file === "pyproject.toml") {
        for (const label of ["Flask", "Django", "FastAPI"])
          if (
            new RegExp(
              "(^|[\\n\\[,'\\\"])\\s*" + label + "(?=[\\s@=<>~!\\[,'\\\"]|$)",
              "i",
            ).test(text)
          )
            row.frameworks.push(label);
      }
      if (rules !== undefined) {
        if (!Array.isArray(rules) || rules.length > 64) throw Error();
        work.push({
          root,
          source: f.path,
          patterns: rules.map((raw) =>
            pattern(
              raw,
              file === "package.json" || file === "pnpm-workspace.yaml",
            ),
          ),
          marker: file.startsWith("settings.gradle")
            ? "Gradle project"
            : file === "pom.xml"
              ? "Maven"
              : file === "go.work"
                ? "Go module"
                : "npm package",
        });
      }
    } catch {
      gaps.push(f.path);
    }
  }
  let budget = 100000;
  for (const w of work) {
    const prefix = w.root === "." ? "" : w.root + "/";
    const members = [];
    let exceeded = false;
    for (const r of roots.values()) {
      if (
        !r.markers.includes(w.marker) ||
        r.path === w.root ||
        !r.path.startsWith(prefix)
      )
        continue;
      const path = r.path.slice(prefix.length).split("/");
      if ((budget -= w.patterns.length) < 0 || path.length > 64) {
        exceeded = true;
        break;
      }
      if (
        w.patterns.some((p) => !p.negative && matches(p.parts, path)) &&
        !w.patterns.some((p) => p.negative && matches(p.parts, path))
      )
        members.push(r);
    }
    if (exceeded) gaps.push(w.source);
    else for (const row of members) row.memberships.push(w.source);
  }
  return {
    roots: [...roots.values()].map((r) => ({
      ...r,
      frameworks: [...new Set(r.frameworks)],
    })),
    gaps,
    skipped,
  };
}
