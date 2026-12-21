# MARK_5.16 Public package tracing accuracy

21 December 2026 · [Request flows](../../docs/mark-5/flow.md) · [Earlier synthetic checks](flow.md)

Across 20 selected JS files from 16 public projects, the final scanner matched 24 of 25 labeled cross-package call sites and 13 of 14 selected paths. **Only the last four projects were held out from tuning.** All six emitted links on that sample matched and one was missing. Five successes share the same target, so these counts give little evidence about broader accuracy.

## Measured results

Each run ID below ends with the linked suffix of RO-M5-20261221. Rows for the same sample reuse the same labels and inputs.

| Run | Sample and scanner | Correct / labeled calls | Extra calls | Exact paths |
|---|---|---:|---:|---:|
| [20](public-flow-20261221-20.json) | A, original | 10/13 | 0 | 4/7 |
| [21](public-flow-20261221-21.json) | A, export metadata and var changes | 13/13 | 0 | 7/7 |
| [22](public-flow-20261221-22.json) | B, first evaluation | 2/5 | 0 | 1/4 |
| [23](public-flow-20261221-23.json) | B, immediate require calls supported | 5/5 | 0 | 4/4 |
| [24](public-flow-20261221-24.json) | A, final regression | 13/13 | 0 | 7/7 |
| [25](public-flow-20261221-25.json) | C, held out until final evaluation | 6/7 | 0 | 2/3 |

- [A](public-flow-labels.json) includes Fastify, find-my-way, safe-regex2, fast-deep-equal, fast-querystring, fast-decode-uri-component, fastq and reusify. Misses involved properties attached to Router, a callback annotation on parse and a legacy var binding.
- [B](public-flow-second.json) uses other Fastify files, Pino, quick-format-unescaped, fast-json-stringify and rfdc. Three calls invoked the result of require immediately.
- [C](public-flow-holdout.json) covers pino-abstract-transport, split2, thread-stream and real-require. The missed call is in thread-stream/lib/worker.js at line 124. Its target realImport is constructed with new Function in real-require/src/index.js at line 4. The scanner does not model that declaration. This is a false negative. Keep the original score if later work adds support.

## Method and limitations

The GitHub API lookup failed with ENOTFOUND. These tests used published npm files already present locally. The [benchmark](../../research/mark-5/public-flow.mjs) checks installed and locked versions, records source hashes and repository metadata, and runs the production extractor, manifest compatibility checks, workspace assembly and flow traversal. It marks each input partial. It supplies selected packages directly and bypasses GitHub discovery. No third-party source is copied into this record.

Labels were prepared by reading the source before scoring each sample. There was no independent second reviewer. Each crossing records the caller package, enclosing declaration line (1 for module scope), call line, provider package, provider declaration line and optional caller file. Locations default to the first listed source file. The scorer compares all emitted package edges within each group against those labels, counting duplicate predictions as extras. A path must match the ordered sequence of file and declaration locations. Paths are static possibilities, including conditional branches.

These small CommonJS samples do not measure whole-repository recall, HTTP routing, database lineage or runtime behavior. The next evaluation should freeze labels for fresh repository revisions before changing the scanner. Report ingestion failures separately from missing links.

## Reproduction

The production build and all 64 automated tests passed under Node 22.19.0. With dependencies from the project lockfile installed, run from the root. Use a new run ID for each output. Existing evidence cannot be overwritten by the benchmark. The current scanner reproduces the final rows. Earlier outputs are historical measurements.

```powershell
npm.cmd run build
npm.cmd test
foreach ($sample in 'labels','second','holdout') {
  $run = [guid]::NewGuid().ToString('N')
  node --import tsx research/mark-5/public-flow.mjs "validation/mark-5/public-flow-$run.json" "validation/mark-5/public-flow-$sample.json"
}
```
