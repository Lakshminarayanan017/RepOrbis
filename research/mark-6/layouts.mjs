import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { gitlabInventory } from "../../apps/api/gitlab.ts";
import { SnapshotQueue } from "../../apps/local/snapshot.ts";
import { runtimeEnvironment } from "../../apps/local/supervisor.ts";

const output = process.argv[2];
if (!output || process.env.REPORBIS_EXCLUDE)
  throw Error("Use a new report path and default exclusions");
const files = {
  "package.json": JSON.stringify({
    workspaces: ["apps/ui-*", "!apps/ui-deprecated"],
  }),
  "apps/ui-shell/package.json": '{"name":"shell","dependencies":{"react":"1"}}',
  "apps/ui-deprecated/package.json": "{}",
  "apps/ui-shell-copy/package.json": "{}",
  "apps/ui-shell-copy/nested/package.json": "{}",
  "tool/pnpm-workspace.yaml": "packages:\n  - 'lib/**'\n  - '!lib/draft/**'\n",
  "tool/lib/packages/a/package.json": "{}",
  "tool/lib/draft/b/package.json": "{}",
  "tool/library/c/package.json": "{}",
  "services/go.work": "go 1.22\nuse (\n ./api\n ./api-v2\n)",
  "services/api/go.mod": "module api",
  "services/api-v2/go.mod": "module api2",
  "services/api-test/go.mod": "module test",
  "billing/pom.xml":
    "<project><modules><module>ledger</module></modules></project>",
  "billing/ledger/pom.xml": "<project/>",
  "billing/ledger-old/pom.xml": "<project/>",
  "mobile/settings.gradle.kts": 'include(":app", ":support:lib")',
  "mobile/app/build.gradle.kts": "",
  "mobile/support/lib/build.gradle": "",
  "mobile/app-old/build.gradle": "",
  "dotnet/Team.sln":
    'Project("{id}") = "Library", "src\\Library.csproj", "{project}"',
  "dotnet/src/Library.csproj": '<Project Sdk="Microsoft.NET.Sdk.Web"/>',
  "dotnet/examples/Library.csproj": "<Project/>",
  "vendor/ignore/package.json": "{}",
  "other/settings.gradle": "include(dynamicName)",
  "other/implicit/build.gradle": "",
};
const expected = {
  "apps/ui-shell": ["package.json"],
  "apps/ui-shell-copy": ["package.json"],
  "tool/lib/packages/a": ["tool/pnpm-workspace.yaml"],
  "services/api": ["services/go.work"],
  "services/api-v2": ["services/go.work"],
  "billing/ledger": ["billing/pom.xml"],
  "mobile/app": ["mobile/settings.gradle.kts"],
  "mobile/support/lib": ["mobile/settings.gradle.kts"],
  "dotnet/src": ["dotnet/Team.sln"],
};
const root = mkdtempSync(join(tmpdir(), "ro-layouts-"));
const env = {
  ...runtimeEnvironment(),
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
  GIT_AUTHOR_DATE: "2026-12-22T00:00:00Z",
  GIT_COMMITTER_DATE: "2026-12-22T00:00:00Z",
};
const git = (...args) =>
  execFileSync(
    "git",
    [
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=test@example.invalid",
      "-c",
      "core.autocrlf=false",
      ...args,
    ],
    { cwd: root, env, encoding: "utf8", windowsHide: true, stdio: "pipe" },
  ).trim();
const queue = new SnapshotQueue(":memory:");
try {
  git("init", "-q", "--template=", "--object-format=sha1");
  const bodies = new Map();
  const rows = Object.keys(files)
    .sort()
    .map((path) => {
      const body = files[path],
        absolute = join(root, path);
      mkdirSync(dirname(absolute), { recursive: true });
      writeFileSync(absolute, body);
      const id = createHash("sha1")
        .update("blob " + Buffer.byteLength(body) + "\0" + body)
        .digest("hex");
      bodies.set(id, body);
      return { id, type: "blob", mode: "100644", path };
    });
  git("add", ".");
  git("commit", "-qm", "layout");
  const commit = git("rev-parse", "HEAD");
  const send = async (url) => {
    if (url.endsWith("/org%2Fdemo"))
      return Response.json({
        visibility: "public",
        path_with_namespace: "org/demo",
        id: 1,
      });
    if (url.endsWith("/commits/" + commit))
      return Response.json({ id: commit });
    if (url.includes("/tree?")) return Response.json(rows);
    const oid = url.split("/").at(-2);
    assert.ok(bodies.has(oid));
    return new Response(bodies.get(oid));
  };
  const results = [];
  for (const excluded of [
    [],
    ["apps/ui-shell", "services/api", "mobile/support"],
    [],
  ]) {
    process.env.REPORBIS_EXCLUDE = JSON.stringify(excluded);
    const { report: local, reused } = queue.run({ root, id: "demo" });
    const remote = await gitlabInventory(
      "https://gitlab.com/org/demo",
      commit,
      send,
    );
    const wanted = Object.fromEntries(
      Object.entries(expected).filter(
        ([path]) =>
          !excluded.some((e) => path === e || path.startsWith(e + "/")),
      ),
    );
    for (const result of [local, remote]) {
      const observed = Object.fromEntries(
        result.layout.roots
          .filter((r) => r.memberships.length)
          .map((r) => [r.path, r.memberships]),
      );
      assert.deepEqual(observed, wanted);
      assert.equal(result.policyExcluded, excluded.length);
      assert.deepEqual(result.layout.gaps, ["other/settings.gradle"]);
      assert.ok(
        result.files.every(
          (f) => !excluded.some((e) => f.path.startsWith(e + "/")),
        ),
      );
    }
    assert.deepEqual(local.layout, remote.layout);
    results.push({
      excluded,
      expected: Object.keys(wanted).length,
      providersMatch: true,
      missed: 0,
      extra: 0,
      flaggedUnsupported: local.layout.gaps,
      reused,
    });
  }
  assert.deepEqual(
    results.map((r) => r.reused),
    [false, false, true],
  );
  writeFileSync(
    output,
    JSON.stringify(
      {
        commit,
        paths: rows.length,
        local: "Git",
        remote: "simulated GitLab",
        results,
      },
      null,
      2,
    ) + "\n",
    { flag: "wx" },
  );
  console.log(results);
} finally {
  delete process.env.REPORBIS_EXCLUDE;
  queue.close();
  rmSync(root, { recursive: true, force: true, maxRetries: 4 });
}
