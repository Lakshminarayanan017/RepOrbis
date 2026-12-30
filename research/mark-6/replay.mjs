import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import Fastify from "fastify";
import { publicAnalysis } from "../../apps/api/public.ts";
import { setTimeout as wait } from "node:timers/promises";
const output = process.argv[2];
if (!output) throw Error("Specify a new output path");
const app = Fastify(),
  origin = "http://127.0.0.1:4317",
  name = "example/store";
const sha = "1".repeat(40),
  tree = "2".repeat(40);
const counts = { accepted: 0, backpressure: 0, withheld: 0, recovered: 0 };
let revoked = false,
  inFlight = 0,
  peak = 0;
publicAnalysis(app, origin, async (input) => {
  inFlight++;
  peak = Math.max(peak, inFlight);
  try {
    await wait(1);
    if (input.endsWith("/git/commits/" + sha))
      return Response.json({ sha, tree: { sha: tree } });
    if (input.includes("/git/trees/"))
      return Response.json({
        sha: tree,
        truncated: false,
        tree: [
          {
            type: "blob",
            mode: "100644",
            sha: "3".repeat(40),
            size: 20,
            path: "src/sales.ts",
          },
        ],
      });
    return Response.json({
      id: 1,
      full_name: name,
      private: revoked,
      visibility: revoked ? "private" : "public",
    });
  } finally {
    inFlight--;
  }
});
const scan = () =>
  app.inject({
    method: "POST",
    url: "/account/discovery",
    headers: { origin },
    payload: { url: "https://github.com/" + name, sha },
  });
const start = performance.now();
try {
  await app.ready();
  for (let i = 0; i < 25; i++) {
    const results = await Promise.all(Array.from({ length: 6 }, scan));
    for (const r of results) {
      if (r.statusCode === 429) {
        counts.backpressure++;
        assert.ok(!r.body.includes("sales.ts"));
      } else {
        assert.equal(r.statusCode, 200);
        assert.equal(r.json().files[0].path, "src/sales.ts");
        counts.accepted++;
      }
    }
    revoked = true;
    const denied = await scan();
    assert.equal(denied.statusCode, 503);
    assert.ok(!denied.body.includes("sales.ts"));
    counts.withheld++;
    revoked = false;
    assert.equal((await scan()).statusCode, 200);
    counts.recovered++;
  }
  const report = {
    transport: "Fastify inject with simulated GitHub",
    rounds: 25,
    requests: 200,
    counts,
    peak,
    elapsedMs: Math.round(performance.now() - start),
  };
  writeFileSync(output, JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
  console.log(report);
  assert.deepEqual(counts, {
    accepted: 125,
    backpressure: 25,
    withheld: 25,
    recovered: 25,
  });
  assert.equal(peak, 1);
} finally {
  await app.close();
}
