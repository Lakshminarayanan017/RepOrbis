import { scan } from "./workspace.ts";
import { save } from "./report.ts";
import { join } from "node:path";
import { homedir } from "node:os";
import type { Selection } from "./git.ts";

const args = process.argv.slice(2);
if (!args.length || args.includes("--help")) {
  console.log(
    "Usage: npm run scan -- web=../web api=../api [--link=web:api]\nUse alias@FULL_COMMIT=path for a pinned revision. Use only approved, non-sensitive repositories.",
  );
  process.exit(args.length ? 0 : 1);
}
try {
  const selected: Selection[] = [],
    links: string[] = [];
  for (const arg of args) {
    if (arg.startsWith("--link=")) {
      links.push(arg.slice(7));
      continue;
    }
    const match =
      /^([a-z][a-z0-9_-]{0,39})(?:@([a-f0-9]{40}|[a-f0-9]{64}))?=(.+)$/.exec(
        arg,
      );
    if (!match)
      throw Error(
        "Expected alias=path, alias@commit=path or --link=consumer:provider",
      );
    selected.push({ id: match[1], pin: match[2], root: match[3] });
  }
  const result = scan(selected, links);
  const root =
    process.env.REPORBIS_DATA_DIR ??
    join(process.env.LOCALAPPDATA ?? homedir(), ".reporbis");
  const file = save(result, join(root, "local"));
  for (const r of result.inventory)
    console.log(r.id, r.commit, r.analyzed + " TS inputs");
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
