import { spawnSync } from "node:child_process";

// Supply runtime essentials only. In particular don't pass provider credentials,
// Git overrides or Node preload settings down to repository workers.
export function runtimeEnvironment() {
  const keep = new Set([
    "PATH",
    "PATHEXT",
    "SYSTEMROOT",
    "WINDIR",
    "COMSPEC",
    "TEMP",
    "TMP",
    "TMPDIR",
    "LANG",
    "LC_ALL",
    "TZ",
  ]);
  return Object.fromEntries(
    Object.entries(process.env).filter(([key]) => keep.has(key.toUpperCase())),
  );
}
export function supervise(
  worker: string,
  input: string,
  limits = { heapMiB: 384, timeoutMs: 110000, outputBytes: 96 * 1024 * 1024 },
) {
  const result = spawnSync(
    process.execPath,
    ["--max-old-space-size=" + limits.heapMiB, "--import", "tsx", worker],
    {
      env: {
        ...runtimeEnvironment(),
        REPORBIS_EXCLUDE: process.env.REPORBIS_EXCLUDE,
      },
      input,
      windowsHide: true,
      timeout: limits.timeoutMs,
      maxBuffer: limits.outputBytes,
    },
  );
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw Error(
      result.stderr?.toString().trim().slice(0, 2048) ||
        "Inventory worker stopped",
    );
  const boundary = result.stdout.indexOf(10);
  const commit = result.stdout.subarray(0, boundary).toString();
  if (
    !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit) ||
    boundary < 0 ||
    result.stdout[boundary + 1] !== 123 ||
    result.stdout.at(-1) !== 10
  )
    throw Error("Incomplete inventory response");
  return { commit, body: result.stdout.subarray(boundary + 1) };
}
