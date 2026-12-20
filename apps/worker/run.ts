import { createStore, type Lease } from "../../packages/core/store.ts";
import { prepare } from "./fixtures.ts";
import { analyze } from "./index.ts";
import { fingerprint } from "./version.ts";

process.once(
  "message",
  ({ file, path, leases }: { file: string; path: string; leases: Lease[] }) => {
    try {
      prepare(path);
      const db = createStore(file);
      try {
        for (const lease of leases) {
          const snapshot = analyze(path, lease.workspace);
          if (fingerprint() !== lease.input)
            throw Error("Inputs changed during analysis");
          db.publish(
            lease.tenant,
            lease.workspace,
            snapshot,
            lease.expected,
            lease,
          );
        }
      } finally {
        db.close();
      }
    } catch (err) {
      console.error(err);
      process.exitCode = 1;
    } finally {
      // Node 22 finishes dispatching queued IPC messages after this callback.
      setImmediate(() => {
        if (process.connected) process.disconnect();
      });
    }
  },
);
