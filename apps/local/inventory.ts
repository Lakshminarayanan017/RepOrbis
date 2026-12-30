import { once } from "node:events";
import { selections, mounted } from "./selection.ts";
import { supervise } from "./supervisor.ts";
import { fileURLToPath } from "node:url";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { homedir } from "node:os";
const args = process.argv.slice(2);
if (args.includes("--help") || !args.length) {
  console.log(
    "npm run inventory -- [--resume | --clean] [--files] [--lfs] [--module=child:parent:relative/path] alias[@FULL_COMMIT|@refs/heads/main|@refs/tags/v1]=path ...",
  );
  process.exit(args.length ? 0 : 1);
}
const options = {
  files: args.includes("--files"),
  resume: args.includes("--resume"),
  clean: args.includes("--clean"),
};
const roots = args.filter(
  (a) => !["--resume", "--clean", "--files"].includes(a),
);
const dir = resolve(
  process.env.REPORBIS_DATA_DIR ??
    join(process.env.LOCALAPPDATA ?? homedir(), ".reporbis"),
);
mkdirSync(dir, { recursive: true, mode: 0o700 });
const database = join(dir, "inventory-6a.sqlite");
const worker = fileURLToPath(new URL("./inventory-worker.ts", import.meta.url));
if ((options.resume && options.clean) || !roots.length)
  throw Error("Specify roots and use one recovery mode");
const { ordered, bindings } = selections(roots, options.resume);
const published = new Map<string, (typeof ordered)[number]>();
for (const root of ordered) {
  try {
    const binding = bindings.get(root.id);
    const parent = binding && published.get(binding.parent);
    if (binding && !parent) throw Error("Parent inventory unavailable");
    const { commit, body } = supervise(
      worker,
      JSON.stringify({ database, root, binding, parent, options }),
    );
    published.set(root.id, {
      ...(binding ? mounted(root, binding, parent!) : root),
      pin: commit,
    });
    if (!process.stdout.write(body)) await once(process.stdout, "drain");
  } catch (error) {
    console.error(
      root.id,
      error instanceof Error ? error.message : "Inventory failed",
    );
    process.exitCode = 1;
  }
}
