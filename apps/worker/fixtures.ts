import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { analyze } from "./index.ts";
export const profiles = ["baseline", "edited", "unbound"];
export function prepare(path: string) {
  execFileSync(
    process.platform === "win32" ? "python" : "python3",
    ["-B", "validation/mark-4/prepare_fixtures.py", path],
    { timeout: 60000 },
  );
}
export function fixtures() {
  const dir = mkdtempSync(join(tmpdir(), "reporbis-"));
  const path = join(dir, "inputs");
  try {
    prepare(path);
    return new Map(profiles.map((p) => [p, analyze(path, p)]));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
