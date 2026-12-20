import { readFileSync } from "node:fs";
import ts from "typescript";
import { hash } from "./index.ts";
export function fingerprint() {
  return hash([
    ts.version,
    ...[
      "validation/mark-4/prepare_fixtures.py",
      "apps/worker/index.ts",
      "apps/worker/fixtures.ts",
      "apps/worker/run.ts",
    ].map((path) => readFileSync(path, "utf8").replaceAll("\r\n", "\n")),
  ]);
}
