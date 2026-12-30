import assert from "node:assert/strict";
import {
  writeFileSync,
  appendFileSync,
  mkdtempSync,
  rmSync,
  existsSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as pause } from "node:timers/promises";
import { authority } from "../../packages/core/access.ts";
import { createStore } from "../../packages/core/store.ts";
import { coordinator } from "../../apps/api/coordinator.ts";
import { fixtures } from "../../apps/worker/fixtures.ts";
import { hash } from "../../apps/worker/index.ts";

const output = process.argv[2];
if (!output || existsSync(output)) throw Error("Specify a fresh report");
const hosted = process.argv[3] === "--hosted",
  seconds = hosted ? 180 : 60;
const dir = mkdtempSync(join(tmpdir(), "ro-concurrent-"));
const results = {
  seconds,
  clients: 4,
  completed: 0,
  duplicatesRefused: 0,
  batches: 0,
  passed: false,
};
const db = createStore(join(dir, "index.db")),
  access = authority(":memory:");
try {
  const sources = [...fixtures().values()];
  const members = Object.fromEntries(
    Array.from({ length: 4 }, (_, i) => [
      "client" + i,
      { role: "worker", repos: Object.keys(sources[0].pins) },
    ]),
  );
  const until = Date.now() + 600000;
  const tenant = "synthetic";
  access.apply({ tenant, epoch: 1, state: "active", members, until });
  const clients = Object.keys(members).map((actor) => ({
    actor,
    token: access.issue(tenant, actor, until),
    count: 0,
  }));
  const seen = new Set(),
    latencies = [];
  const start = Date.now();
  do {
    const batch = results.batches++;
    const tasks = Array.from({ length: 12 }, (_, i) => ({
      tenant,
      epoch: 1,
      workspace: "w" + batch + "-" + i,
      snapshot: sources[i % sources.length],
    }));
    const app = coordinator(access, db, tasks);
    try {
      const address = await app.listen({ host: "127.0.0.1", port: 0 });
      async function work(client) {
        const send = async (body) => {
          const response = await fetch(address + "/worker", {
            method: "POST",
            redirect: "error",
            signal: AbortSignal.timeout(10000),
            headers: {
              authorization: "Bearer " + client.token,
              "content-type": "application/json",
            },
            body: JSON.stringify(body),
          });
          return { status: response.status, body: await response.json() };
        };
        for (;;) {
          const before = performance.now();
          const { status, body: lease } = await send({ action: "claim" });
          assert.equal(status, 200);
          if (lease.idle) return;
          assert.ok(lease.ticket && !seen.has(lease.workspace));
          seen.add(lease.workspace);
          const task = tasks.find((t) => t.workspace === lease.workspace);
          assert.equal(task.snapshot.profile, lease.profile);
          await pause(10);
          const publish = {
            action: "publish",
            ...lease,
            snapshot: task.snapshot,
          };
          assert.equal((await send(publish)).body.revision, 1);
          latencies.push(performance.now() - before);
          assert.equal((await send(publish)).status, 404);
          results.duplicatesRefused++;
          client.count++;
        }
      }
      const finished = await Promise.allSettled(clients.map(work));
      for (const r of finished) if (r.status === "rejected") throw r.reason;
      for (const t of tasks) {
        assert.equal(db.current(tenant, t.workspace), 1);
        assert.equal(db.job(tenant, t.workspace).attempts, 1);
        assert.equal(hash(db.read(tenant, t.workspace, 1)), hash(t.snapshot));
        results.completed++;
      }
    } finally {
      await app.close();
    }
    await pause(Math.max(0, start + results.batches * 1000 - Date.now()));
  } while (Date.now() - start < seconds * 1000);
  const end = Date.now();
  latencies.sort((a, b) => a - b);
  assert.equal(seen.size, results.completed);
  assert.equal(results.completed, results.duplicatesRefused);
  assert.ok(
    clients.every((c) => c.count > 0) && results.batches >= seconds / 2,
  );
  Object.assign(results, {
    start,
    end,
    perClient: clients.map((c) => c.count),
    p95ClaimThroughPublishMs: Math.ceil(
      latencies[Math.ceil(latencies.length * 0.95) - 1],
    ),
    passed: true,
  });
  if (hosted)
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      "start=" +
        start +
        "\nend=" +
        end +
        "\ncompleted=" +
        results.completed +
        "\n",
    );
} finally {
  db.close();
  access.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  writeFileSync(output, JSON.stringify(results, null, 2) + "\n", {
    flag: "wx",
  });
  console.log(results);
}
