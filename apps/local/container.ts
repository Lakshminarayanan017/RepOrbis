import { buildSync } from "esbuild";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { lstatSync, realpathSync } from "node:fs";
import { readExclusions } from "../worker/inventory.ts";

export function bundleWorker(outfile: string) {
  buildSync({
    entryPoints: [
      fileURLToPath(new URL("./inventory-worker.ts", import.meta.url)),
    ],
    bundle: true,
    platform: "node",
    target: "node22",
    format: "cjs",
    outfile,
  });
}
export const localDockerHost =
  process.platform === "win32"
    ? "--host=npipe:////./pipe/docker_engine"
    : "--host=unix:///var/run/docker.sock";
export function containerArgs(root: string, worker: string, image: string) {
  if (!/^sha256:[a-f0-9]{64}$/.test(image))
    throw Error("Set REPORBIS_INVENTORY_IMAGE to an approved local image ID");
  const git = join(realpathSync(root), ".git");
  if (!lstatSync(git).isDirectory() || realpathSync(git) !== git)
    throw Error("Expected a normal Git directory");
  const mount = (source: string, target: string) => {
    if (/[,"\r\n]/.test(source)) throw Error("Unsupported bind path");
    return (
      "type=bind,source=" +
      source +
      ",target=" +
      target +
      ",readonly,bind-recursive=disabled"
    );
  };
  return [
    localDockerHost,
    "run",
    "--rm",
    "--pull=never",
    "--network=none",
    "--read-only",
    "--cap-drop=ALL",
    "--security-opt=no-new-privileges",
    "--user=65534:65534",
    "--pids-limit=64",
    "--cpus=1",
    "--memory=768m",
    "--memory-swap=768m",
    "--no-healthcheck",
    "--log-driver=none",
    "--tmpfs=/tmp:rw,noexec,nosuid,nodev,size=64m",
    "--mount",
    mount(git, "/repo/.git"),
    "--mount",
    mount(worker, "/worker.cjs"),
    "--env",
    "REPORBIS_EXCLUDE=" + JSON.stringify(readExclusions()),
    "--interactive",
    "--entrypoint=/usr/bin/timeout",
    image,
    "--signal=KILL",
    "110s",
    "node",
    "--max-old-space-size=384",
    "/worker.cjs",
  ];
}
