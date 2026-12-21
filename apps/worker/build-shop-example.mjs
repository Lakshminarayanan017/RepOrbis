import { writeFileSync } from "node:fs";
import {
  sources,
  results,
  edges,
  documents,
  schemas,
} from "./shop-example.mjs";
import { extract } from "./code-map.mjs";
const maps = results.map((r) => [
  r.name,
  {
    ...extract(
      [{ path: "index.js", text: sources[r.packageName] }],
      ["index.js"],
      [{ path: "openapi.yaml", text: documents[r.packageName] }],
      [{ path: "schema.prisma", text: schemas[r.packageName] }],
    ),
    schemaSkipped: 0,
    schemaFailed: [],
    contractSkipped: 0,
    contractFailed: [],
    failed: [],
    skipped: { limit: 0, excluded: 0, unsafe: 0 },
    pins: Object.fromEntries(r.dependencies.map((pkg) => [pkg, "1.2.0"])),
    lockUnavailable: false,
    eligible: 1,
    unscanned: 0,
    oversized: 0,
    truncated: false,
  },
]);
writeFileSync(
  new URL("../web/src/shop-example.json", import.meta.url),
  JSON.stringify(
    { maps, results, edges, sources, documents, schemas },
    null,
    2,
  ) + "\n",
);
