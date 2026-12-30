import { scan } from "./workspace.ts";
import { save } from "./report.ts";
import { join } from "node:path";
import { homedir } from "node:os";
import { pin, type Selection } from "./git.ts";
import { selections, bindModule } from "./selection.ts";

const args = process.argv.slice(2);
if (!args.length || args.includes("--help")) {
  console.log(
    "Usage: npm run scan -- web=../web api=../api [--link=web:api] [--lfs] [--module=child:parent:relative/path]\nUse alias@FULL_COMMIT=path or alias@refs/heads/main=path or alias@refs/tags/v1=path. Use only approved, non-sensitive repositories.",
  );
  process.exit(args.length ? 0 : 1);
}
try {
  const links = args
    .filter((a) => a.startsWith("--link="))
    .map((a) => a.slice(7));
  const { ordered, bindings } = selections(
    args.filter((a) => !a.startsWith("--link=")),
  );
  const chosen = new Map<string, Selection>();
  for (const root of ordered) {
    const binding = bindings.get(root.id);
    const selection = binding
      ? bindModule(root, binding, chosen.get(binding.parent)!)
      : root;
    chosen.set(root.id, { ...selection, pin: pin(selection).commit });
  }
  const selected = [...chosen.values()];
  const result = scan(selected, links);
  const root =
    process.env.REPORBIS_DATA_DIR ??
    join(process.env.LOCALAPPDATA ?? homedir(), ".reporbis");
  const file = save(result, join(root, "local"));
  for (const r of result.inventory)
    console.log(
      r.id,
      r.commit,
      r.analyzed + " TS inputs",
      r.lfsVerified + " LFS verified",
      r.lfsSkipped + " LFS skipped",
    );
  console.log(
    result.matches.length +
      " package matches · " +
      result.findings.length +
      " fields · " +
      result.unresolved.length +
      " unresolved reads",
  );
  console.log("Offline report:", file);
} catch (error) {
  console.error(error instanceof Error ? error.message : "Local scan failed");
  process.exitCode = 1;
}
