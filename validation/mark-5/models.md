# MARK_5.17 Validation

21 December 2026 · [Data models guide](../../docs/mark-5/models.md) · [Earlier public package measurements](public-flow.md)

## Tracing regressions

Run IDs use the prefix RO-M5-20261221. All three previously labeled sets have now informed implementation changes. Their results measure regression coverage. The [original held-out score](public-flow-20261221-25.json) remains six of seven calls and two of three paths.

| Run | Sample | Correct calls | Extra calls | Exact paths |
|---|---|---:|---:|---:|
| [26](public-flow-20261221-26.json) | C, including the realImport binding | 7/7 | 0 | 3/3 |
| [29](public-flow-20261221-29.json) | A | 13/13 | 0 | 7/7 |
| [30](public-flow-20261221-30.json) | B | 5/5 | 0 | 4/4 |

The workspace could not resolve api.github.com (ENOTFOUND). The [package tree harness](../../research/mark-5/package-tree.mjs) supplied installed npm files through a simulated GitHub transport. It exercised the discovery endpoint, blob verification, worker, workspace assembly and selected paths. Synthetic tree identifiers are local digests. No live GitHub ingestion or runtime accuracy claim follows from this check.

## Package tree coverage

| Fastify 5.7.4 | [Run 27](package-tree-20261221-27.json) | [Run 28](package-tree-20261221-28.json) |
|---|---:|---:|
| Eligible files | 286 | 287 |
| Files scanned | 192 | 287 |
| Oversized files | 1 | 0 |
| Nodes | 4,735 | 8,870 |
| Unresolved calls | 15,659 | 29,829 |
| Elapsed milliseconds | 4,184 | 5,876 |

The file count and size limits changed between runs. The second scan included more tests. Unresolved calls include external and dynamic targets and have no labeled denominator here. Times are single local observations with simulated downloads. Both runs retained the seven selected calls and three paths in sample C. In run 28, all 363 eligible files across five packages were attempted. One thread-stream fixture, test/syntax-error.mjs, failed parsing. There were no failed file reads or omitted graph entries. The tree check measures presence of selected links only.

## Model evidence

Type checking and production build passed. All 71 automated tests passed with no skips. The [model checks](../../tests/models.test.mjs) cover incomplete schemas, privacy, duplicate names and an HTTP path reaching a Prisma read. Adding a competing literal registration turned that path into a gap. The [models browser test](../../tests/models-browser.mjs), Services and Request flows passed in headless Chrome. Selecting a write, opening its trace and returning preserved the model selection. The models layout fit a 390 × 844 viewport.

The [run 31 preview](models-20261221-31.png) shows the four-repository synthetic example. Eight models link to 64 Prisma sites. Payments has eight Payment reads and eight AuditEvent writes. The other three repositories map the same audit table name, with their access sites kept separate. These are synthetic declarations. No live database was queried.

## Reproduction

Use Node 22.19.0, the locked dependencies and Chrome. Run from the project root. The benchmark outputs refuse to overwrite a prior run. Set RO_MODELS_PREVIEW to a fresh PNG path for another capture.

```powershell
node apps/worker/build-shop-example.mjs
npm.cmd run build
node --import tsx --test --test-concurrency=2 "tests/*.test.ts" "tests/*.test.mjs"
node --import tsx tests/models-browser.mjs
node --import tsx tests/flow-browser.mjs
node --import tsx tests/services-browser.mjs
$run = [guid]::NewGuid().ToString('N')
node --import tsx research/mark-5/package-tree.mjs "validation/mark-5/package-tree-$run.json"
foreach ($sample in 'labels','second','holdout') {
  node --import tsx research/mark-5/public-flow.mjs "validation/mark-5/public-flow-$run-$sample.json" "validation/mark-5/public-flow-$sample.json"
}
```
