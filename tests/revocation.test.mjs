import { test } from "node:test";
import assert from "node:assert/strict";
import { parse } from "yaml";
import { revocationWorkflow } from "../research/mark-6/private-fixture.mjs";

const config = parse(revocationWorkflow());
const step = config.jobs.revoke.steps[0];
const code = step.run.split("\n").slice(1, -2).join("\n");
const run = new (Object.getPrototypeOf(async () => {}).constructor)(
  "process",
  "fetch",
  "console",
  code,
);
async function simulate(overrides = {}, changes = {}) {
  const env = {
    GITHUB_ACTIONS: "true",
    GITHUB_EVENT_NAME: "workflow_dispatch",
    GITHUB_JOB: "revoke",
    GITHUB_REPOSITORY: "demo/reporbis-permission-lab",
    GITHUB_REPOSITORY_ID: "7",
    GITHUB_SHA: "b".repeat(40),
    ACCESS: "reader",
    FIXTURE_TOKEN: "disposable-test",
    ...overrides,
  };
  const meta = {
    id: 7,
    full_name: env.GITHUB_REPOSITORY,
    private: true,
    visibility: "private",
    fork: false,
    archived: false,
  };
  const marker = "export const sampleTotal = 42;\n";
  const file = {
    path: "sample.ts",
    type: "file",
    encoding: "base64",
    size: marker.length,
    content: Buffer.from(marker).toString("base64"),
  };
  const replies = [
    [200, meta],
    [404],
    [200, file],
    [200, meta],
    [204],
    [401],
    [401],
  ];
  const calls = [],
    messages = [];
  const request = async (url, options) => {
    const i = calls.length;
    calls.push({ url, ...options });
    const [status, data] = changes[i] ?? replies[i];
    return new Response(data ? JSON.stringify(data) : null, { status });
  };
  const proc = { env, exitCode: 0 };
  await run(proc, request, {
    log: (s) => messages.push(s),
    error: (s) => messages.push(s),
  });
  assert.ok(!messages.join("").includes(env.FIXTURE_TOKEN));
  return { calls, status: proc.exitCode };
}
test("manual job invalidates only its own token and retries identical reads", async () => {
  assert.deepEqual(config.on, { workflow_dispatch: {} });
  assert.deepEqual(config.jobs.revoke.permissions, { contents: "read" });
  assert.equal(step.env.FIXTURE_TOKEN, "${{ github.token }}");
  const { calls, status } = await simulate();
  assert.equal(status, 0);
  assert.equal(calls.length, 7);
  assert.deepEqual(
    calls.filter((c) => c.method === "DELETE").map((c) => c.url),
    ["https://api.github.com/installation/token"],
  );
  assert.equal(calls[5].url, calls[2].url);
  assert.equal(calls[6].url, calls[0].url);
  for (const [i, c] of calls.entries()) {
    assert.equal(c.redirect, "error");
    assert.equal(
      c.headers.Authorization,
      i === 1 ? undefined : "Bearer disposable-test",
    );
  }
});
test("no revocation outside lab or after failed preliminary checks", async () => {
  for (const [overrides, changes] of [
    [{ GITHUB_JOB: "reader" }, {}],
    [{ GITHUB_REPOSITORY: "demo/RepOrbis" }, {}],
    [{ GITHUB_EVENT_NAME: "push" }, {}],
    [{}, { 3: [403] }],
  ]) {
    const { calls, status } = await simulate(overrides, changes);
    assert.equal(status, 1);
    assert.ok(!calls.some((c) => c.method === "DELETE"));
  }
});
test("ambiguous denial, failed revocation or residual read access fails the job", async () => {
  for (const changes of [
    { 4: [403] },
    { 5: [200] },
    { 5: [404] },
    { 5: [429] },
    { 6: [200] },
    { 6: [503] },
  ])
    assert.equal((await simulate({}, changes)).status, 1);
});
