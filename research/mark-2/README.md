# MARK_2 reproducibility guide

[Decision report](../../docs/mark-2/MARK_2-deep-research.md) · [Measured outputs](../../validation/mark-2/results.json)

All scripts are research fixtures. Run in a disposable checkout with scratch space. They generate local files under the system temporary directory. The TypeScript experiments read external source as data. They do not run the Zod application's scripts. The storage benchmark creates databases and CSV files in a unique scratch directory. Remove only the scratch directories belonging to your run after the processes exit.

## Environment

Windows x64. Python 3.10.0 with SQLite 3.35.5 and FTS5. Node 22.19.0 with experimental node:sqlite 3.50.4 for storage. The installed LadybugDB native module was 0.22.0 with its Windows binding. Semantic and incremental runs used Node 24.13.0 and TypeScript 5.9.3. Use isolated npm dependency directories or install the packages adjacent to copies of the scripts. Resolve the listed dependencies locally or through NODE_PATH. No hosted credentials required.

Example commands from a temporary directory containing the scripts. Use Node 24 for the first group. The public reference checkout must be clean and at the recorded commit. The Git revision check alone cannot detect uncommitted edits.

```sh
git clone https://github.com/colinhacks/zod.git zod
git -C zod checkout --detach e3309646b9165cffa3e0af305d9c01f6167bc2da
npm install --ignore-scripts typescript@5.9.3 typescript-language-server@5.1.3 @sourcegraph/scip-typescript@0.6.2 @scip-code/scip@0.10.0 @bufbuild/protobuf@2.17.0 vscode-jsonrpc@8.2.1
node semantics.cjs
node incremental.cjs zod
python retrieval.py zod
python bridge.py
python recovery.py
```

Run semantics.cjs again with RO_ENTRY_ONLY=1 in the environment for the single-open-file condition. It uses a temporary workspace. Use RO_SCRATCH to choose a different existing parent folder. This lab did not pin all transitive packages. Initialization timing varies with host load and project discovery. The final two semantic runs ran concurrently, so use the captured milliseconds for diagnostics only.

In a separate npm directory with storage.cjs and Node 22.19, install @ladybugdb/core@0.22.0 with its matching native package. Verify that require('@ladybugdb/core') loads before benchmarking. Run node storage.cjs, then repeat with RO_SKEW=1. Optional numeric arguments replace the node counts. Leave Python assertions enabled. The research folder supplies the scripts and results. External package caches and the Zod checkout are excluded.

## Storage comparison

[storage.cjs](storage.cjs) generates exactly the same unique directed edges for both stores. One successor edge, a modular permutation and an edge to the local hundred-node hub form the base, with duplicate endpoint pairs removed. Under skew, every fiftieth source also links to node 9. The target 9 already connects to hub 0. This deliberately constructs a high-fanout reverse path.

| Nodes | Regular edges | Skewed edges |
|---:|---:|---:|
| 10,000 | 30,001 | 30,201 |
| 100,000 | 300,001 | 302,001 |
| 300,000 | 900,001 | 906,001 |

SQLite uses a table with covering indexes in both directions. LadybugDB uses a node table and a relationship table, two connection threads and a 256 MiB buffer setting. CSV preparation, imports and index creation are outside the query timer. Each timed operation includes driver preparation or parsing, execution and row materialization. Validation and sorting occur after timing. SQLite uses a synchronous interface. LadybugDB is asynchronous. The experiment measures application-visible local latency on this host. It cannot isolate engine execution alone.

Leaf is the one-step reverse lookup of node 37. Hub, two and three are exact-length walks of 1, 2 and 3 incoming relationships to node 0. Wide is one step to node 9. These queries return distinct endpoints at the stated length. The separate bridge experiment measures shortest distances up to a bound. Three warm-ups precede 20 measurements per engine and query, with alternating order and nearest-rank percentiles. Every completed query was compared with the sorted independent JavaScript result. Raw results contain counts, summary times and short identification checksums, without individual timings.

| Graph | Nodes | Query | Expected endpoints | SQLite median / p95 ms | LadybugDB median / p95 ms |
|---|---:|---|---:|---:|---:|
| Regular | 10,000 | leaf | 2 | 0.529 / 0.763 | 2.331 / 2.884 |
| Regular | 10,000 | hub | 102 | 0.661 / 0.923 | 6.461 / 9.128 |
| Regular | 10,000 | two | 202 | 0.803 / 0.966 | 9.778 / 10.675 |
| Regular | 10,000 | three | 333 | 1.024 / 1.118 | 18.189 / 19.572 |
| Regular | 100,000 | leaf | 2 | 0.314 / 0.605 | 1.871 / 2.39 |
| Regular | 100,000 | hub | 102 | 0.465 / 0.658 | 5.051 / 5.671 |
| Regular | 100,000 | two | 202 | 0.563 / 0.791 | 9.809 / 10.61 |
| Regular | 100,000 | three | 333 | 1.065 / 1.161 | 20.937 / 21.814 |
| Regular | 300,000 | leaf | 2 | 0.575 / 1.106 | 2.325 / 3.219 |
| Regular | 300,000 | hub | 102 | 0.651 / 0.894 | 6.181 / 7.728 |
| Regular | 300,000 | two | 202 | 0.845 / 0.981 | 11.229 / 12.761 |
| Regular | 300,000 | three | 333 | 1.206 / 1.473 | 21.166 / 23.976 |
| Skewed | 10,000 | leaf | 2 | 0.444 / 0.713 | 2.05 / 2.617 |
| Skewed | 10,000 | hub | 102 | 0.405 / 0.619 | 4.648 / 5.059 |
| Skewed | 10,000 | two | 399 | 0.796 / 1.041 | 14.453 / 16.123 |
| Skewed | 10,000 | three | 10,000 | Above cap | Above cap |
| Skewed | 10,000 | wide | 202 | 0.604 / 0.693 | 8.117 / 8.578 |
| Skewed | 100,000 | leaf | 2 | 0.44 / 0.607 | 2.17 / 2.573 |
| Skewed | 100,000 | hub | 102 | 0.513 / 0.629 | 4.839 / 5.644 |
| Skewed | 100,000 | two | 2,199 | 2.666 / 3.29 | 69.751 / 86.123 |
| Skewed | 100,000 | three | 100,000 | Above cap | Above cap |
| Skewed | 100,000 | wide | 2,002 | 1.924 / 2.262 | 61.35 / 74.439 |
| Skewed | 300,000 | leaf | 2 | 0.385 / 0.649 | 2.341 / 4.794 |
| Skewed | 300,000 | hub | 102 | 0.578 / 0.843 | 5.533 / 7.049 |
| Skewed | 300,000 | two | 6,199 | Above cap | Above cap |
| Skewed | 300,000 | three | 300,000 | Above cap | Above cap |
| Skewed | 300,000 | wide | 6,002 | Above cap | Above cap |

**Above cap** means the independent in-memory expansion computed the expected result but the lab skipped both timed queries above 5,000 expected endpoints. Earlier unbounded skew trials were stopped during long runs and are excluded. This cap controls the lab only. A production system must bound work during traversal because it cannot know the result size ahead of time. The node and edge counts are synthetic, with no real code payloads, policy joins, simultaneous writers or network. Do not convert these latencies into a production capacity estimate.

## Semantic, indexing and retrieval evidence

[semantics.cjs](semantics.cjs) decodes the SCIP protobuf, finds matching start positions, maps symbols to definition files and asks the server about the same sites. The reported position encoding value 2 denotes UTF-16 code units for this index. The four files cover two Account classes, a re-export and a caller. The final editor change affects only the open document. The input intentionally contains one missing member and one any receiver.

[incremental.cjs](incremental.cjs) creates full compiler programs with lab options and applies each edit to an in-memory overlay on a clean baseline. It compares raw text hashes, outgoing resolved module paths and emitted declaration hashes. The replay substitutes fresh facts in the selected region. The recorded missed and removed arrays should both be empty. Run additional deletion and new-module tests before implementing a production invalidator.

[retrieval.py](retrieval.py) loads all .ts files under packages/zod/src/v4 into FTS5, ranks by BM25 with path tie-breaking and compares expected file ranks. The direct lookup recognizes explicit exported const, function, class and interface definitions with one expression. No model or compiler contributed to its ranking. The symbol and correct scope were supplied to the task.

| Known core export | Expected path | Whole-file rank | Scoped rank | Declaration rank |
|---|---|---:|---:|---:|
| $ZodCheck | core/checks.ts | 1 | 1 | 1 |
| $ZodAsyncError | core/core.ts | 4 | 2 | 1 |
| $ZodError | core/errors.ts | 7 | 1 | 1 |
| treeifyError | core/errors.ts | 5 | 1 | 1 |
| prettifyError | core/errors.ts | 4 | 1 | 1 |
| JSONSchemaGenerator | core/json-schema-generator.ts | 1 | 1 | 1 |
| toJSONSchema | core/json-schema-processors.ts | 23 | 6 | 1 |
| $ZodCyclicError | core/memoizer.ts | 1 | 1 | 1 |
| safeParse | core/parse.ts | 50 | 13 | 1 |
| email | core/regexes.ts | 36 | 7 | 1 |
| $ZodRegistry | core/registries.ts | 1 | 1 | 1 |
| $ZodType | core/schemas.ts | 3 | 1 | 1 |
| $ZodPipe | core/schemas.ts | 13 | 2 | 1 |
| joinValues | core/util.ts | 62 | 1 | 1 |
| version | core/versions.ts | 5 | 3 | 1 |

## Cross-repository and recovery evidence

[bridge.py](bridge.py) includes a narrow in-memory graph and a release evidence function. The comparison oracle propagates reachable vertices by repeated edge scans while the implementation uses a queue. It checks distances only, under one active version per node. Handwritten cases separately test candidate and grant handling, depth, budget, environments, evidence and rollback-sensitive digest decisions. Do not use the simulated verified flag or digest-length check as an attestation verifier.

[recovery.py](recovery.py) launches its own child process against fresh local databases. Each writer exits deliberately with code 77 at the selected boundary. The parent checks a long-lived reader, fresh connection, integrity, receipts and rejection of an outdated expected pointer. Ten sequential revoke-and-regrant interleavings check policy freshness. These checks do not model live identity systems, network propagation or all concurrency races.
