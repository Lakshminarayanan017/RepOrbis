import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bundleWorker, containerArgs } from "./container.ts";
import { selections } from "./selection.ts";

const args = process.argv.slice(2);
if (!args.length || args.includes("--help")) {
  console.log(
    "npm run inventory:isolated -- alias[@pin]=path [--files] [--lfs]",
  );
  process.exitCode = args.length ? 0 : 1;
} else {
  const dir = mkdtempSync(join(tmpdir(), "ro-worker-"));
  try {
    const { ordered, bindings } = selections(
      args.filter((a) => a !== "--files"),
    );
    if (ordered.length !== 1 || bindings.size)
      throw Error("Select a single checkout");
    const [root] = ordered;
    const worker = join(dir, "worker.cjs");
    const command = containerArgs(
      root.root,
      worker,
      process.env.REPORBIS_INVENTORY_IMAGE ?? "",
    );
    bundleWorker(worker);
    const result = spawnSync("docker", command, {
      input: JSON.stringify({
        database: ":memory:",
        root: { ...root, root: "/repo" },
        options: {
          files: args.includes("--files"),
          clean: true,
          resume: false,
        },
      }),
      timeout: 130000,
      maxBuffer: 96 * 1024 * 1024,
      windowsHide: true,
    });
    if (result.error) throw result.error;
    if (result.status !== 0)
      throw Error("Container failed with exit " + result.status);
    const boundary = result.stdout.indexOf(10);
    const commit = result.stdout.subarray(0, boundary).toString();
    const report = JSON.parse(result.stdout.subarray(boundary + 1).toString());
    if (
      !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit) ||
      report.commit !== commit ||
      report.id !== root.id
    )
      throw Error("Invalid inventory response");
    console.log(JSON.stringify(report));
  } catch (e) {
    console.error(
      "Isolated inventory withheld",
      e instanceof Error ? e.message : "unavailable",
    );
    process.exitCode = 1;
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}
