# MARK_6A large local inventories

22 December 2026 · [Limits and recovery](../../docs/mark-6/phase-1.md) · [Earlier checks](local-objects.md)

## Path volume

The [scale benchmark](../../research/mark-6/scale.mjs) created real Git trees with synthetic paths in a temporary repository. Each directory pointed to the same 1,000-entry subtree. All leaves used one blob. The 100,000-path listing occupied 10,500,000 bytes even without sizes, exceeding the previous 8 MiB buffer. An initial attempt to run the older listing ended with a Windows cleanup lock. No baseline timing was obtained.

The [first completed run](scale-20261222-18.json) used the revised reader. The [second run](scale-20261222-19.json) started with a fresh CLI worker, then used the queue directly to check the cached result and alternate between revisions. Every retained path and blob ID was compared with its generated label.

| Input paths | Observed result |
| ---: | --- |
| 100,000 | All 100,000 listed, zero over limit |
| 110,000 | 100,000 listed, 10,000 explicitly over limit |
| 270,000 | Entry cap rejected the job, released the lease and retained the previous publication |

No changes were reported across incomplete listings. In the second run the cache read took 715 ms. Four direct queue rebuilds took 3.383 to 3.630 seconds each. Peak resident memory of the benchmark driver was 559,904 KiB. This measures the driver, including its buffers and direct queue calls. It does not measure peak worker memory. The worker old-space setting controls only part of process memory.

## Mixed package contents

The [package benchmark](../../research/mark-6/package-tree.mjs) built a temporary Git commit from installed JS, TS, MJS, CJS and JSON files in the [75-package corpus](manifests-20261222-11.json). It verified package manifest digests, calculated Git object IDs directly from each input and checked the omitted paths against expected exclusion patterns. The layout was constructed locally. It does not reproduce upstream repository histories.

The [measured run](package-tree-20261222-22.json) contained 63,376,897 bytes across 2,730 paths. All 2,111 listed paths matched their expected sizes and object IDs, covering 2,084 distinct blobs. The remaining 619 paths matched exclusion rules. Manifest selection skipped 22 candidates and reported zero gaps among selected inputs. A clean rebuild matched the first result.

## Regression coverage

The [scale tests](../../tests/inventory-scale.test.mjs) covered 4,097 distinct simulated blobs across two size batches, duplicate content, excluded paths, malformed Git responses and continuation after a failed worker. [History validation](history-20261222-20.json) repeated three committed RepOrbis revisions. The [backup restore](restore-20261222-21.json) preserved the previous result and recovered the pending revision after simulated lease expiry.

Type checking passed. The full automated run passed 113 tests in 157.5 seconds with zero failures, skips or cancellations. The ingestion browser check passed desktop and narrow-screen checks with simulated provider responses. Other browser suites were not rerun in this round.

## Reproduction

Use the project root with dependencies installed, default exclusions and the same package versions as the reference corpus. A new run ID preserves earlier results.

```powershell
$run = [guid]::NewGuid().ToString('N')
node --import tsx research/mark-6/scale.mjs "validation/mark-6/scale-$run.json"
node --import tsx research/mark-6/package-tree.mjs "validation/mark-6/package-tree-$run.json"
node --import tsx research/mark-6/ingestion.mjs "validation/mark-6/history-$run.json" 08cf689f13d147716be1819dbf0e901d06a91b1e
node --import tsx research/mark-6/interruption.mjs "validation/mark-6/restore-$run.json" --restore
node node_modules/typescript/bin/tsc --noEmit
node --import tsx --test --test-concurrency=2 "tests/*.test.ts" "tests/*.test.mjs"
node --import tsx tests/ingestion-browser.mjs
```

## Remaining limits

Phase 1 remains open. The live Express API request again failed with ENOTFOUND. These checks cover local inventory correctness and process boundaries. They leave live provider permissions, large independent enterprise histories, sustained load, OS isolation, timeout and memory exhaustion drills, and private access validation open. Tracing accuracy cannot be inferred from file counts.
