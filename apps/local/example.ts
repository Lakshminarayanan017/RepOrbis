import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { save } from "./report.ts";
import { scan } from "./workspace.ts";
const dir = mkdtempSync(join(tmpdir(), "reporbis-example-"));
try {
  const pin = execFileSync(
    process.platform === "win32" ? "python" : "python3",
    ["-B", "validation/mark-5/local_example.py", dir],
    { encoding: "utf8", timeout: 60000 },
  ).trim();
  const api = { id: "orders", root: join(dir, "orders") };
  const client = { id: "portal", root: join(dir, "portal") };
  const out = join(
    process.env.REPORBIS_DATA_DIR ??
      join(process.env.LOCALAPPDATA ?? homedir(), ".reporbis"),
    "examples",
  );
  const links = ["portal:orders"];
  console.log(
    "Original report:",
    save(scan([api, { ...client, pin }], links), out),
  );
  console.log("Updated report:", save(scan([api, client], links), out));
} finally {
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
}
