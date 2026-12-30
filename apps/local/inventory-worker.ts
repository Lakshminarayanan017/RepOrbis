import { readFileSync } from "node:fs";
import { bindModule, type Mapping } from "./selection.ts";
import type { Selection } from "./git.ts";
import { SnapshotQueue } from "./snapshot.ts";

type Request = {
  database: string;
  root: Selection;
  binding?: Mapping;
  parent?: Selection;
  options: { clean: boolean; resume: boolean; files: boolean };
};
try {
  const { database, root, binding, parent, options }: Request = JSON.parse(
    readFileSync(0, "utf8"),
  );
  if (binding && !parent) throw Error("Parent inventory unavailable");
  const selection = binding ? bindModule(root, binding, parent!) : root;
  const queue = new SnapshotQueue(database);
  try {
    const { report, ...job } = queue.run(selection, options);
    const { files, ...rest } = report;
    // The first line is for the supervisor. Avoid decoding the large file list twice.
    const body = JSON.stringify({
      ...rest,
      mount: selection.mount,
      ...job,
      count: files.length,
      ...(options.files ? { files } : {}),
    });
    process.stdout.write(report.commit + "\n" + body + "\n");
  } finally {
    queue.close();
  }
} catch (error) {
  process.stderr.write(
    (error instanceof Error ? error.message : "Inventory failed") + "\n",
  );
  process.exitCode = 1;
}
