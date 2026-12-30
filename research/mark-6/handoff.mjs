import assert from "node:assert/strict";
import {
  appendFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { gzipSync, gunzipSync } from "node:zlib";
import { spawnSync } from "node:child_process";
import { coordinator } from "../../apps/api/coordinator.ts";
import { authority } from "../../packages/core/access.ts";
import { createStore } from "../../packages/core/store.ts";
import { fixtures } from "../../apps/worker/fixtures.ts";
import { hash } from "../../apps/worker/index.ts";

// Only a new synthetic index travels between jobs. Sessions and policy stay local.
async function stage(mode, dir, run, encoded) {
  const file = join(dir, "synthetic.db");
  let old;
  if (mode === "resume") {
    const bundle = JSON.parse(
      gunzipSync(Buffer.from(encoded, "base64"), {
        maxOutputLength: 1024 * 1024,
      }),
    );
    if (
      bundle.run !== run ||
      bundle.digest !== hash([run, bundle.index, bundle.claim])
    )
      throw Error("Mismatched handoff");
    writeFileSync(file, Buffer.from(bundle.index, "base64"), { flag: "wx" });
    old = bundle.claim;
  }
  let time = 100;
  const now = () => time;
  const snapshot = fixtures().get("baseline");
  const task = { tenant: "lab", workspace: "demo", epoch: 1, snapshot };
  const access = authority(":memory:", now);
  const worker = { role: "worker", repos: Object.keys(snapshot.pins) };
  access.apply({
    tenant: "lab",
    epoch: 1,
    until: 1000,
    state: "active",
    members: { first: worker, second: worker },
  });
  const first = access.issue("lab", "first", 900),
    second = access.issue("lab", "second", 900);
  const db = createStore(file, now);
  const app = coordinator(access, db, [task], 10);
  const send = (token, payload) =>
    app.inject({
      method: "POST",
      url: "/worker",
      headers: { authorization: "Bearer " + token },
      payload,
    });
  const claim = async (token) => {
    const response = await send(token, { action: "claim" });
    assert.equal(response.statusCode, 200);
    return response.json();
  };
  let initial;
  try {
    assert.equal(db.current("lab", "demo"), 0);
    if (mode === "claim") {
      initial = await claim(first);
      assert.ok(initial.ticket);
    } else {
      assert.deepEqual(await claim(second), { idle: true });
      time = 110;
      const replacement = await claim(second);
      assert.ok(replacement.ticket && replacement.ticket !== old.ticket);
      const stale = () => send(first, { ...old, action: "publish", snapshot });
      assert.equal((await stale()).statusCode, 404);
      assert.equal(db.current("lab", "demo"), 0);
      const publish = { ...replacement, action: "publish", snapshot };
      assert.equal((await send(second, publish)).json().revision, 1);
      assert.equal((await send(second, publish)).statusCode, 404);
      assert.equal((await stale()).statusCode, 404);
      assert.deepEqual(await claim(first), { idle: true });
      assert.equal(db.job("lab", "demo").attempts, 2);
      assert.equal(hash(db.read("lab", "demo", 1)), hash(snapshot));
    }
  } finally {
    await app.close();
    db.close();
    access.close();
  }
  if (initial) {
    const index = readFileSync(file).toString("base64");
    const packet = gzipSync(
      JSON.stringify({
        run,
        index,
        claim: initial,
        digest: hash([run, index, initial]),
      }),
    ).toString("base64");
    if (packet.length > 60000) throw Error("Oversized handoff");
    return packet;
  }
}

const mode = process.argv[2] ?? "local";
const dir = mkdtempSync(join(tmpdir(), "reporbis-handoff-"));
try {
  if (mode === "local") {
    const output = join(dir, "output");
    const child = (action, packet = "") =>
      spawnSync(
        process.execPath,
        ["--import", "tsx", "research/mark-6/handoff.mjs", action],
        {
          env: {
            ...process.env,
            HANDOFF_RUN: "local",
            HANDOFF_FILE: output,
            HANDOFF_PACKET: packet,
          },
          encoding: "utf8",
          timeout: 120000,
          windowsHide: true,
        },
      );
    const started = child("claim");
    assert.equal(started.status, 0, started.stderr);
    const packet = readFileSync(output, "utf8").trim().split("packet=")[1];
    await assert.rejects(
      stage("resume", dir, "another-run", packet),
      /Mismatched handoff/,
    );
    const damaged = JSON.parse(gunzipSync(Buffer.from(packet, "base64")));
    damaged.index = damaged.index.slice(4);
    await assert.rejects(
      stage(
        "resume",
        dir,
        "local",
        gzipSync(JSON.stringify(damaged)).toString("base64"),
      ),
      /Mismatched handoff/,
    );
    const resumed = child("resume", packet);
    assert.equal(resumed.status, 0, resumed.stderr);
    console.log(
      "Separate processes passed on one host. Two attempts, one publication.",
    );
  } else {
    if (!["claim", "resume"].includes(mode) || !process.env.HANDOFF_RUN)
      throw Error("Invalid stage");
    const result = await stage(
      mode,
      dir,
      process.env.HANDOFF_RUN,
      process.env.HANDOFF_PACKET,
    );
    if (result)
      appendFileSync(
        process.env.HANDOFF_FILE ?? process.env.GITHUB_OUTPUT,
        "packet=" + result + "\n",
      );
    console.log(
      mode === "claim"
        ? "Synthetic lease checkpoint ready"
        : "Recovered one revision after two attempts. Stale and duplicate results rejected.",
    );
  }
} finally {
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
}
