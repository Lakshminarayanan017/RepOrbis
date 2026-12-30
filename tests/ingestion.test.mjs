import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { inventory, readExclusions } from "../apps/worker/inventory.ts";
import { projects } from "../apps/worker/projects.ts";
import { GraphCache } from "../apps/api/graph-cache.ts";
import { publicTree } from "../apps/api/tree.ts";
import { SnapshotQueue, snapshot } from "../apps/local/snapshot.ts";
import { pin } from "../apps/local/git.ts";
import { publicFixture, urls, origin } from "./public-fixture.mjs";
const root = "a".repeat(40),
  sub = "b".repeat(40);
const entry = (path) => ({
  path,
  type: "blob",
  size: 22,
  sha: "c".repeat(40),
  mode: "100644",
});
const dir = (path) => ({ path, type: "tree", sha: sub, mode: "040000" });
const signal = new AbortController().signal;
function temp(t) {
  const path = mkdtempSync(join(tmpdir(), "reporbis-ingestion-"));
  t.after(() => rmSync(path, { recursive: true, force: true, maxRetries: 3 }));
  return path;
}
test("large truncated tree recovers by SHA with subtree reuse, prefix exclusions and no duplicate paths", async () => {
  let hits = 0;
  const answer = await publicTree(
    root,
    async (path) => {
      hits++;
      if (path.endsWith("?recursive=1"))
        return { sha: root, truncated: true, tree: [entry("stale")] };
      if (path.endsWith(root))
        return {
          sha: root,
          truncated: false,
          tree: [dir("a"), dir("b"), dir("private"), dir("dist")],
        };
      return {
        sha: sub,
        truncated: false,
        tree: Array.from({ length: 3200 }, (_, i) => entry(i + ".ts")),
      };
    },
    ["private"],
    signal,
  );
  assert.equal(hits, 3);
  assert.equal(answer.files.length, 6400);
  assert.equal(answer.skippedDirs, 2);
  assert.equal(answer.recovery, "recovered");
  assert.equal(answer.files[3200].path, "b/0.ts");
  assert.equal(answer.truncated, false);
});
test("over-budget recursive tree can recover, corrupt subtree retains only initial partial evidence, quota and cancellation propagate", async () => {
  const first = { sha: root, truncated: true, tree: [entry("known.js")] };
  const read = async (p) =>
    p.includes("?")
      ? first
      : { sha: root, truncated: false, tree: [dir("../x")] };
  const snapshot = await publicTree(root, read, [], signal);
  assert.equal(snapshot.truncated, true);
  assert.equal(snapshot.recovery, "incomplete");
  assert.deepEqual(
    snapshot.files.map((f) => f.path),
    ["known.js"],
  );
  const fallback = await publicTree(
    root,
    async (p) => {
      if (p.includes("?")) throw Error("size");
      return { ...first, truncated: false };
    },
    [],
    signal,
  );
  assert.equal(fallback.recovery, "recovered");
  await assert.rejects(
    publicTree(
      root,
      async (p) => {
        if (p.includes("?")) return first;
        throw Error("quota");
      },
      [],
      signal,
    ),
    /quota/,
  );
  await assert.rejects(
    publicTree(root, read, [], AbortSignal.abort()),
    /abort/i,
  );
});
test("npm, pnpm and Go declarations determine membership independently from project markers", () => {
  const texts = new Map(
    Object.entries({
      "package.json": JSON.stringify({
        workspaces: { packages: ["apps/**", "!apps/demo"] },
      }),
      "apps/demo/package.json": "{}",
      "apps/api/package.json": JSON.stringify({
        name: "@acme/api",
        dependencies: { express: "1" },
      }),
      "apps/api/pyproject.toml": 'dependencies = ["fastapi>=0.1"]',
      "pnpm-workspace.yaml": "packages:\n  - libs/*",
      "libs/ui/package.json": '{"devDependencies":{"react":"*"}}',
      "team/go.work": "go 1.22\nuse (\n ./billing\n)",
      "team/billing/go.mod": "module billing",
      "team/web.csproj": '<Project Sdk="Microsoft.NET.Sdk.Web"/>',
      "backend/pom.xml":
        "<project><artifactId>spring-boot-starter-web</artifactId><modules><module>api</module></modules></project>",
      "backend/api/pom.xml": "<project/>",
      "broken/package.json": '{"workspaces":["../*"]}',
      "odd/pnpm-workspace.yaml": "packages: &list [*list]",
    }),
  );
  const files = inventory({
    tree: [...texts.keys()].map(entry),
    truncated: false,
  }).files;
  const result = projects(files, texts),
    at = (p) => result.roots.find((r) => r.path === p);
  assert.deepEqual(at("apps/api").memberships, ["package.json"]);
  assert.deepEqual(at("apps/api").frameworks, ["Express", "FastAPI"]);
  assert.deepEqual(at("apps/demo").memberships, []);
  assert.deepEqual(at("libs/ui").memberships, ["pnpm-workspace.yaml"]);
  assert.deepEqual(at("team/billing").memberships, ["team/go.work"]);
  assert.deepEqual(at("team").frameworks, ["ASP.NET Core"]);
  assert.deepEqual(at("backend/api").memberships, ["backend/pom.xml"]);
  assert.deepEqual(at("backend").frameworks, ["Spring Boot"]);
  assert.deepEqual(result.gaps.sort(), [
    "broken/package.json",
    "odd/pnpm-workspace.yaml",
  ]);
});
test("Files API verifies metadata, respects path boundaries and withholds excluded files", async (t) => {
  for (const p of ["../x", "x//y", "/tmp", "x/*", ""])
    assert.throws(() => readExclusions(JSON.stringify([p])));
  const old = process.env.REPORBIS_EXCLUDE;
  process.env.REPORBIS_EXCLUDE = '["apps/hide"]';
  const app = publicFixture(
    [
      {},
      {
        "package.json": '{"workspaces":["apps/*"]}',
        "apps/hide/index.ts": "export function hidden(){}",
        "apps/hide2/package.json":
          '{"name":"visible","dependencies":{"fastify":"*"}}',
      },
    ],
    "TypeScript",
  );
  if (old === undefined) delete process.env.REPORBIS_EXCLUDE;
  else process.env.REPORBIS_EXCLUDE = old;
  t.after(() => app.close());
  const request = (path) =>
    app.inject({
      method: "POST",
      url: "/account/discovery",
      headers: { origin },
      payload: { url: urls[1], sha: "2".repeat(40), path },
    });
  const r = (await request()).json();
  assert.equal(r.policyExcluded, 1);
  assert.deepEqual(r.layout.roots[1].frameworks, ["Fastify"]);
  assert.deepEqual(r.layout.roots[1].memberships, ["package.json"]);
  assert.equal((await request("apps/hide/index.ts")).statusCode, 422);
});
test("graph receipts detect plausible edits and isolate policy namespaces across restarts", (t) => {
  const db = join(temp(t), "graph.db"),
    map = { nodes: [], edges: [], failed: [], unresolvedCalls: 20 };
  let cache = new GraphCache(db);
  assert.ok(cache.put(1, root, map));
  cache.close();
  cache = new GraphCache(db, '["private"]');
  assert.equal(cache.get(1, root), undefined);
  cache.close();
  const sql = new DatabaseSync(db);
  sql.exec("UPDATE graphs SET payload=replace(payload,'20','21')");
  sql.close();
  cache = new GraphCache(db);
  assert.equal(cache.get(1, root), undefined);
  cache.close();
});
test("local branch and tag snapshots survive interrupted publication, stale workers, tampering and moved HEAD", (t) => {
  let q;
  t.after(() => q?.close());
  const base = temp(t),
    cwd = join(base, "project");
  mkdirSync(cwd);
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Test",
        "-c",
        "user.email=fixture@example.invalid",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { cwd, encoding: "utf8", windowsHide: true },
    ).trim();
  git("init", "-q", "-b", "main");
  const write = (p, s) => writeFileSync(join(cwd, p), s);
  const commit = () => {
    git("add", ".");
    git("commit", "-qm", "fixture");
    return git("rev-parse", "HEAD");
  };
  write(
    "asset",
    "version https://git-lfs.github.com/spec/v1\noid sha256:" +
      "a".repeat(64) +
      "\nsize 1024\n",
  );
  write("package.json", '{"name":"first"}');
  const first = commit();
  git("tag", "v1");
  const file = join(base, "q.sqlite"),
    s = { id: "test", root: cwd };
  q = new SnapshotQueue(file);
  const a = q.run({ ...s, pin: "refs/tags/v1" });
  assert.equal(a.report.commit, first);
  assert.deepEqual(a.report.lfs, ["asset"]);
  assert.ok(q.run(s).reused);
  write("package.json", '{"name":"second"}');
  write("main.go", "package main");
  const second = commit();
  assert.equal(pin({ ...s, pin: "refs/heads/main" }).commit, second);
  assert.equal(pin({ ...s, pin: "refs/tags/v1" }).commit, first);
  assert.throws(() => pin({ ...s, pin: "HEAD~1" }));
  assert.throws(
    () =>
      q.run(s, {
        build() {
          throw Error("interrupted");
        },
      }),
    /interrupted/,
  );
  assert.equal(
    q.db.prepare("SELECT published FROM jobs").get().published,
    first,
  );
  q.close();
  write("third.ts", "let a=1");
  commit();
  q = new SnapshotQueue(file);
  const r = q.run(s, { resume: true });
  assert.equal(r.report.commit, second);
  assert.deepEqual(r.changes, { added: 1, changed: 1, removed: 0 });
  assert.equal(r.attempts, 2);
  const other = new SnapshotQueue(file);
  try {
    assert.throws(
      () =>
        q.run(s, {
          now: () => 10,
          build(repo, rules) {
            assert.throws(() => other.run(s, { now: () => 11 }), /owns/);
            other.run(s, { now: () => 130000 });
            return snapshot(repo, rules);
          },
        }),
      /expired/,
    );
  } finally {
    other.close();
  }
  const clean = q.run(s, { clean: true });
  assert.deepEqual(q.run(s).report, clean.report);
  q.db.exec("UPDATE jobs SET payload='{}'");
  assert.throws(() => q.run(s), /receipt/);
  assert.deepEqual(q.run(s, { clean: true }).report, clean.report);
});
import { ScanQueue } from "../apps/api/scan-queue.ts";
import Fastify from "fastify";
import { publicAnalysis } from "../apps/api/public.ts";
test("bounded queue preserves FIFO, removes cancelled requests and ignores duplicate release", async () => {
  const queue = new ScanQueue(),
    controller = new AbortController(),
    log = [];
  const release = await queue.acquire(signal);
  const first = queue.acquire(signal).then((exit) => {
    log.push(1);
    exit();
    exit();
  });
  const cancelled = queue.acquire(controller.signal);
  const last = [3, 4].map((i) =>
    queue.acquire(signal).then((exit) => {
      log.push(i);
      exit();
    }),
  );
  await assert.rejects(queue.acquire(signal), /quota/);
  controller.abort();
  await assert.rejects(cancelled, /abort/i);
  release();
  release();
  await Promise.all([first, ...last]);
  assert.deepEqual(log, [1, 3, 4]);
  (await queue.acquire(signal))();
});
test("access revoked during inventory delivery cannot disclose paths", async (t) => {
  const app = Fastify();
  t.after(() => app.close());
  let lookups = 0;
  publicAnalysis(app, origin, async (url) => {
    if (url.includes("/git/commits/"))
      return Response.json({ sha: root, tree: { sha: sub } });
    if (url.includes("/git/trees/"))
      return Response.json({
        sha: sub,
        truncated: false,
        tree: [entry("restricted.ts")],
      });
    return Response.json({
      full_name: "org/repo",
      id: 1,
      private: ++lookups > 1,
      visibility: "public",
    });
  });
  const res = await app.inject({
    method: "POST",
    url: "/account/discovery",
    headers: { origin },
    payload: { url: "https://github.com/org/repo", sha: root },
  });
  assert.equal(lookups, 2);
  assert.equal(res.statusCode, 503);
  assert.ok(!res.body.includes("restricted"));
});
test("LFS source is withheld from graph and outline, other files remain available", async (t) => {
  const app = publicFixture(
    [
      {},
      {
        "remote.ts":
          "version https://git-lfs.github.com/spec/v1\noid sha256:" +
          "a".repeat(64) +
          "\nsize 1024\n",
        "healthy.ts": "export function healthy(){}",
      },
    ],
    "TypeScript",
  );
  t.after(() => app.close());
  const request = (opt) =>
    app.inject({
      method: "POST",
      url: "/account/discovery",
      headers: { origin },
      payload: { url: urls[1], sha: "2".repeat(40), ...opt },
    });
  const g = (await request({ graph: true })).json().map;
  assert.deepEqual(g.lfs, ["remote.ts"]);
  assert.deepEqual(g.failed, ["remote.ts"]);
  assert.ok(g.nodes.some((n) => n.name === "healthy"));
  assert.equal((await request({ path: "remote.ts" })).statusCode, 422);
});

test("package wildcards match one segment without overlapping prefix and suffix", () => {
  const texts = new Map([
    [
      "package.json",
      JSON.stringify({
        workspaces: ["packages/api*-v1", "!packages/api-old*", "tools/abc*bc"],
      }),
    ],
    ...[
      "packages/api-v1",
      "packages/api-blue-v1",
      "packages/api-old-v1",
      "packages/api-nested/x-v1",
      "tools/abc",
      "tools/abcbc",
    ].map((path) => [path + "/package.json", "{}"]),
  ]);
  const files = inventory({
    tree: [...texts.keys()].map(entry),
    truncated: false,
  }).files;
  const layout = projects(files, texts);
  assert.deepEqual(layout.gaps, []);
  assert.deepEqual(
    layout.roots.filter((r) => r.memberships.length).map((r) => r.path),
    ["packages/api-v1", "packages/api-blue-v1", "tools/abcbc"],
  );
});

test("revocation removes graph entries across policies and scoped memory without touching neighbors", (t) => {
  const path = join(temp(t), "cache.sqlite"),
    map = { nodes: [], edges: [], failed: [] };
  for (const policy of ["[]", '["private"]']) {
    const c = new GraphCache(path, policy);
    try {
      for (const id of [1, 11]) assert.ok(c.put(id, sub, map));
    } finally {
      c.close();
    }
  }
  const c = new GraphCache(path);
  try {
    for (const id of [1, 11]) c.remember(id, root, Buffer.from("sample"));
    c.revoke(1);
    assert.equal(c.read(1, root), undefined);
    assert.ok(c.read(11, root));
  } finally {
    c.close();
  }
  for (const policy of ["[]", '["private"]']) {
    const reopened = new GraphCache(path, policy);
    try {
      assert.equal(reopened.get(1, sub), undefined);
      assert.deepEqual(reopened.get(11, sub), map);
    } finally {
      reopened.close();
    }
  }
});
test("cached graph access loss evicts the saved tree when the final identity changes", async (t) => {
  const path = join(temp(t), "graphs.sqlite");
  const prior = new GraphCache(path);
  try {
    prior.put(1, sub, { nodes: [], edges: [], failed: [] });
  } finally {
    prior.close();
  }
  const app = Fastify();
  let reads = 0;
  publicAnalysis(
    app,
    origin,
    async (url) =>
      url.includes("/git/commits/")
        ? Response.json({ sha: root, tree: { sha: sub } })
        : Response.json({
            id: ++reads,
            full_name: "org/repo",
            private: false,
            visibility: "public",
          }),
    path,
  );
  try {
    const r = await app.inject({
      method: "POST",
      url: "/account/discovery",
      headers: { origin },
      payload: { url: "https://github.com/org/repo", sha: root, graph: true },
    });
    assert.equal(r.statusCode, 503);
    assert.equal(reads, 2);
  } finally {
    await app.close();
  }
  const after = new GraphCache(path);
  try {
    assert.equal(after.get(1, sub), undefined);
  } finally {
    after.close();
  }
});
test("empty, missing revision and excluded manifest results withhold withdrawn evidence", async () => {
  const before = process.env.REPORBIS_EXCLUDE;
  try {
    process.env.REPORBIS_EXCLUDE = '["package.json"]';
    for (const mode of ["empty", "missing", "excluded"]) {
      const app = Fastify();
      let checks = 0;
      publicAnalysis(app, origin, async (url) => {
        if (url.includes("/commits?"))
          return Response.json(mode === "missing" ? [] : [{ sha: root }]);
        return Response.json({
          id: 1,
          full_name: "org/repo",
          private: ++checks > 1,
          visibility: "public",
          language: "Sensitive",
          default_branch: mode === "empty" ? null : "main",
        });
      });
      try {
        const r = await app.inject({
          method: "POST",
          url: "/account/public-analysis",
          headers: { origin },
          payload: { urls: ["https://github.com/org/repo"] },
        });
        assert.equal(r.statusCode, 200);
        assert.equal(checks, 2);
        assert.equal(r.json().results[0].sha, "");
        assert.ok(!r.body.includes("Sensitive"));
      } finally {
        await app.close();
      }
    }
  } finally {
    if (before === undefined) delete process.env.REPORBIS_EXCLUDE;
    else process.env.REPORBIS_EXCLUDE = before;
  }
});

test("literal Gradle modules and exact solution projects have scoped membership", () => {
  const texts = new Map(
    Object.entries({
      "settings.gradle.kts":
        'rootProject.name = "shop"\ninclude(":backend:api", "shared")',
      "backend/api/build.gradle.kts": "",
      "backend/other/build.gradle": "",
      "shared/build.gradle": "",
      "tool/settings.gradle": "include ':cli', ':web'",
      "tool/cli/build.gradle": "",
      "tool/web/build.gradle": "",
      "dotnet/App.sln":
        'Project("{id}") = "Library", "src\\Library.csproj", "{project}"',
      "dotnet/src/Library.csproj": "<Project/>",
      "dotnet/other/App.csproj": "<Project/>",
      "dynamic/settings.gradle":
        'include(":billing")\nproject(":billing").projectDir = file("invoices")',
      "dynamic/billing/build.gradle": "",
      "bad/App.sln":
        'Project("{id}") = "App", "api\\Missing.csproj", "{project}"',
      "bad/api/Unrelated.csproj": "<Project/>",
    }),
  );
  const files = inventory({
    tree: [...texts.keys()].map(entry),
    truncated: false,
  }).files;
  const result = projects(files, texts);
  assert.deepEqual(result.gaps.sort(), [
    "bad/App.sln",
    "dynamic/settings.gradle",
  ]);
  assert.deepEqual(
    Object.fromEntries(
      result.roots
        .filter((r) => r.memberships.length)
        .map((r) => [r.path, r.memberships]),
    ),
    {
      "backend/api": ["settings.gradle.kts"],
      shared: ["settings.gradle.kts"],
      "tool/cli": ["tool/settings.gradle"],
      "tool/web": ["tool/settings.gradle"],
      "dotnet/src": ["dotnet/App.sln"],
    },
  );
});
