import Fastify from "fastify";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { publicAnalysis } from "../../apps/api/public.ts";
import { gitlabInventory } from "../../apps/api/gitlab.ts";
import { bounded } from "../../apps/api/discovery.ts";
const output =
  process.argv[2] === "--desktop"
    ? "validation/mark-6/live-" +
      new Date().toISOString().replace(/[:.]/g, "-") +
      ".json"
    : process.argv[2];
if (!output || process.env.REPORBIS_EXCLUDE)
  throw Error("Use a fresh path and default exclusions");
const origin = "http://127.0.0.1:4317";
const results = [];
async function probe(provider, project, run) {
  console.log("Checking", provider, project);
  let transport;
  let stage = "initial lookup";
  async function send(url, options) {
    try {
      const response = await fetch(url, {
        ...options,
        signal: AbortSignal.any([options.signal, AbortSignal.timeout(15000)]),
      });
      if (!response.ok && response.status !== 404)
        transport = "HTTP " + response.status;
      return response;
    } catch (e) {
      transport = e.cause?.code ?? e.name;
      throw e;
    }
  }
  try {
    const evidence = await run(send, (label) => {
      stage = label;
      transport = undefined;
    });
    results.push({ provider, project, status: "passed", ...evidence });
  } catch (e) {
    results.push({
      provider,
      project,
      status: "unverified",
      stage,
      reason:
        transport ??
        (e.code === "ERR_ASSERTION" ? "evidence mismatch" : e.name),
    });
    process.exitCode = 1;
  }
}
await probe("github.com", "expressjs/express", async (send, step) => {
  const app = Fastify();
  try {
    publicAnalysis(app, origin, send);
    const url = "https://github.com/expressjs/express";
    async function post(endpoint, payload) {
      const response = await app.inject({
        method: "POST",
        url: "/account/" + endpoint,
        headers: { origin },
        payload,
      });
      assert.equal(response.statusCode, 200);
      return response.json();
    }
    const head = (await post("public-analysis", { urls: [url] })).results[0];
    assert.match(head.sha, /^[a-f0-9]{40}$/);
    step("parent lookup");
    const metadata = await send(
      "https://api.github.com/repos/expressjs/express/git/commits/" + head.sha,
      { redirect: "error", signal: AbortSignal.timeout(15000) },
    );
    const commit = JSON.parse((await bounded(metadata, 512000)).toString());
    assert.equal(commit.sha, head.sha);
    const parent = commit.parents[0].sha;
    assert.match(parent, /^[a-f0-9]{40}$/);
    assert.notEqual(parent, head.sha);
    const measurements = [];
    for (const sha of [parent, head.sha]) {
      step("inventory " + sha);
      const listing = await post("discovery", { url, sha });
      assert.equal(listing.sha, sha);
      assert.ok(
        listing.files.length && !listing.truncated && !listing.skipped.limit,
      );
      step("graph " + sha);
      const scan = await post("discovery", { url, sha, graph: true });
      assert.equal(scan.repositoryId, head.repositoryId);
      assert.ok(scan.map.nodes.length);
      assert.equal(scan.sha, sha);
      measurements.push({
        sha,
        files: listing.files.length,
        nodes: scan.map.nodes.length,
        reused: scan.scan.reused,
      });
    }
    step("graph replay");
    const replay = await post("discovery", { url, sha: head.sha, graph: true });
    step("clean graph comparison");
    const clean = await post("discovery", {
      url,
      sha: head.sha,
      graph: true,
      clean: true,
    });
    assert.deepEqual(replay.map, clean.map);
    return { measurements, cleanParity: true };
  } finally {
    await app.close();
  }
});
await probe("gitlab.com", "gitlab-org/cli", async (send, step) => {
  const url = "https://gitlab.com/gitlab-org/cli";
  step("default branch inventory");
  const head = await gitlabInventory(url, undefined, send);
  assert.ok(head.files.length && !head.truncated);
  step("pinned replay");
  const replay = await gitlabInventory(url, head.commit, send);
  assert.deepEqual(replay, head);
  return { commit: head.commit, files: head.files.length, replayParity: true };
});
writeFileSync(
  output,
  JSON.stringify({ node: process.version, results }, null, 2) + "\n",
  { flag: "wx" },
);
console.dir(results, { depth: null });
console.log("Report saved to", output);
