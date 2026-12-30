import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import {
  probe,
  prepare,
  workflow,
} from "../research/mark-6/private-fixture.mjs";

const env = {
  GITHUB_REPOSITORY: "demo/reporbis-permission-lab",
  GITHUB_REPOSITORY_ID: "42",
  GITHUB_SHA: "a".repeat(40),
  ACCESS: "reader",
  FIXTURE_TOKEN: "test-only",
};
const marker = "export const sampleTotal = 42;\n";
const metadata = {
  id: 42,
  full_name: env.GITHUB_REPOSITORY,
  private: true,
  visibility: "private",
  fork: false,
  archived: false,
};
const file = {
  type: "file",
  path: "sample.ts",
  encoding: "base64",
  size: marker.length,
  content: Buffer.from(marker).toString("base64") + "\n",
};
const denied = { message: "Resource not accessible by integration" };
function mock(mode, changes = {}) {
  const calls = [];
  const responses = [
    [200, metadata],
    [404, {}],
    mode === "reader"
      ? [200, file]
      : [403, denied, { "x-ratelimit-remaining": "10" }],
    [200, metadata],
  ];
  const request = async (url, opts) => {
    const n = calls.length;
    calls.push({ url, ...opts });
    const [status, body, headers] = changes[n] ?? responses[n];
    return Response.json(body, { status, headers });
  };
  return { calls, request };
}

test("private lab pins the file and never sends a credential on anonymous reads", async () => {
  for (const mode of ["reader", "limited"]) {
    const { calls, request } = mock(mode);
    assert.equal(await probe({ ...env, ACCESS: mode }, request, marker), mode);
    assert.equal(calls.length, 4);
    const base = "https://api.github.com/repos/" + env.GITHUB_REPOSITORY;
    const path = base + "/contents/sample.ts?ref=" + env.GITHUB_SHA;
    assert.deepEqual(
      calls.map((c) => c.url),
      [base, path, path, base],
    );
    for (const [i, c] of calls.entries()) {
      assert.equal(
        c.headers.Authorization,
        i === 1 ? undefined : "Bearer test-only",
      );
      assert.equal(c.redirect, "error");
      assert.equal(c.cache, "no-store");
    }
  }
});
test("public visibility, changed identity, revoked access and inconsistent file data fail closed", async () => {
  for (const changes of [
    { 0: [200, { ...metadata, private: false }] },
    { 0: [200, { ...metadata, fork: true }] },
    { 1: [200, file] },
    { 2: [302, {}] },
    { 2: [200, { ...file, content: "bad" }] },
    { 3: [200, { ...metadata, id: 43 }] },
    { 3: [200, { ...metadata, visibility: "public" }] },
    { 3: [401, {}] },
  ]) {
    await assert.rejects(probe(env, mock("reader", changes).request, marker));
  }
  const { calls, request } = mock("reader");
  for (const override of [
    { GITHUB_REPOSITORY: "demo/RepOrbis" },
    { GITHUB_SHA: "main" },
    { FIXTURE_TOKEN: "" },
  ])
    await assert.rejects(probe({ ...env, ...override }, request, marker));
  assert.equal(calls.length, 0);
});
test("rate limits, absent evidence and unexpectedly readable content cannot count as denial", async () => {
  for (const response of [
    [200, file],
    [404, {}],
    [429, {}],
    [403, denied, { "x-ratelimit-remaining": "0" }],
    [403, denied, { "x-ratelimit-remaining": "3", "retry-after": "1" }],
    [403, { message: "other" }, { "x-ratelimit-remaining": "3" }],
  ]) {
    await assert.rejects(
      probe(
        { ...env, ACCESS: "limited" },
        mock("limited", { 2: response }).request,
        marker,
      ),
    );
  }
});
test("standalone Git fixture contains only dummy code and manual checks with isolated job permissions", async () => {
  const dir = prepare();
  try {
    const git = (...args) =>
      execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
    assert.equal(git("remote"), "");
    assert.equal(git("status", "--porcelain"), "");
    assert.deepEqual(git("ls-files").split(/\r?\n/), [
      ".github/workflows/permissions.yml",
      ".github/workflows/revocation.yml",
      "sample.ts",
    ]);
    assert.equal(readFileSync(join(dir, "sample.ts"), "utf8"), marker);
    const yml = readFileSync(
      join(dir, ".github/workflows/permissions.yml"),
      "utf8",
    );
    assert.equal(yml, workflow());
    const config = parse(yml);
    assert.deepEqual(config.on, { workflow_dispatch: {} });
    assert.deepEqual(config.jobs.reader.permissions, { contents: "read" });
    assert.deepEqual(config.jobs.limited.permissions, {});
    assert.equal(config.jobs.limited.needs, "reader");
    for (const [mode, job] of Object.entries(config.jobs)) {
      const step = job.steps[0];
      assert.equal(step.env.ACCESS, mode);
      const code = step.run.split("\n").slice(1, -2).join("\n");
      const run = new (Object.getPrototypeOf(async () => {}).constructor)(
        "process",
        "fetch",
        "console",
        code,
      );
      const messages = [];
      const fake = { env: { ...env, ACCESS: mode } };
      await run(fake, mock(mode).request, { log: (v) => messages.push(v) });
      assert.deepEqual(messages, [mode + " passed"]);
      await run(
        fake,
        mock(mode, { 3: [403, { message: "test-only" }] }).request,
        { error: (v) => messages.push(v) },
      );
      assert.equal(fake.exitCode, 1);
      assert.ok(!messages.join("").includes("test-only"));
    }
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});
