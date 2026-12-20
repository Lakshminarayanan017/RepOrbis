import { fork } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as wait } from "node:timers/promises";
import { createStore, type Lease } from "../../packages/core/store.ts";
import { profiles } from "./fixtures.ts";
import { fingerprint } from "./version.ts";

export function ready(store: ReturnType<typeof createStore>) {
  return profiles.every((id) => store.current("demo", id) > 0);
}

function execute(file: string, leases: Lease[], signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const dir = mkdtempSync(join(tmpdir(), "reporbis-job-"));
    try {
      const child = fork(new URL("./run.ts", import.meta.url), [], {
        execArgv: ["--import", "tsx"],
        timeout: 90000,
      });
      const stop = () => {
        child.kill();
      };
      signal.addEventListener("abort", stop, { once: true });
      let failure: Error | undefined;
      child.on("error", (err) => {
        failure = err;
      });
      child.once("close", (code) => {
        signal.removeEventListener("abort", stop);
        try {
          rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
        } catch (error) {
          reject(error);
          return;
        }
        if (failure || code !== 0)
          reject(failure ?? Error("Index worker interrupted"));
        else resolve();
      });
      child.send({ file, path: join(dir, "inputs"), leases });
    } catch (error) {
      rmSync(dir, { recursive: true, force: true });
      reject(error);
    }
  });
}

// One child prepares shared Git inputs. Each profile has an independent commit and lease.
export async function refresh(
  file: string,
  signal = new AbortController().signal,
  force = false,
) {
  const db = createStore(file);
  const pending = new Set(force ? profiles : []);
  try {
    let failures = 0;
    const input = fingerprint();
    for (;;) {
      signal.throwIfAborted();
      const leases: Lease[] = [];
      let busy = false;
      try {
        for (const id of profiles) {
          try {
            const lease = db.claim("demo", id, input, 120000, pending.has(id));
            if (lease) leases.push(lease);
          } catch (error) {
            if (!(error instanceof Error && error.message === "Index busy"))
              throw error;
            busy = true;
          }
        }
        if (leases.length) await execute(file, leases, signal);
        for (const lease of leases) {
          if (db.job("demo", lease.workspace)?.state !== "done")
            throw Error("Missing worker receipt");
          pending.delete(lease.workspace);
        }
        if (!busy) return;
      } catch (error) {
        for (const lease of leases) {
          if (db.job("demo", lease.workspace)?.state === "done")
            pending.delete(lease.workspace);
          db.release(lease, signal.aborted ? "cancelled" : "failed");
        }
        signal.throwIfAborted();
        if (++failures >= 3) throw error;
      }
      await wait(busy ? 500 : failures * 250, undefined, { signal });
    }
  } finally {
    db.close();
  }
}
