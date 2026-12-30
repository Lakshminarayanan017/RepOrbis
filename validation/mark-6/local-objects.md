# MARK_6A local ingestion validation

22 December 2026 · [Usage and limits](../../docs/mark-6/local-objects.md) · [Earlier evidence and Phase 1 gates](ingestion.md)

## Local Git and recovery

The [object tests](../../tests/local-objects.test.mjs) used temporary Git repositories. The parent pointed to an earlier child commit than the checked-out HEAD. Both inventory and impact used the earlier commit. Tests also covered explicit resume, inherited exclusions, invalid mappings, initialized Git directory pointers, rejection of an external administrative directory, missing LFS objects, size limits and same-size corruption. The inventory omitted source bodies.

The [history check](history-20261222-12.json) matched Git listings for 99, 179 and 292 files at three RepOrbis revisions. Reopening and clean rebuilding produced the same results. The [interruption drill](interruption-20261222-13.json) terminated a child before publication. The previous snapshot survived, early takeover failed and a retry after simulated lease expiry matched a clean rebuild.

The [backup drill](../../research/mark-6/interruption.mjs) also copied the interrupted database using SQLite's backup API. Recovery ran entirely on the restored copy. The [initial restore](restore-20261222-15.json) and [repeat with the optional restore flag](restore-20261222-16.json) preserved the previous payload, pending revision and lease. The original job stayed unchanged. A [direct recovery rerun](interruption-20261222-17.json) tested the default path. This covers a single local database with the source Git objects still present.

The [contention benchmark](../../research/mark-6/contention.mjs) forced four Windows processes to publish six inventories each to one SQLite key. Each worker rotated through three commits. The benchmark retried rejected claims with a bounded delay. The CLI itself reports contention to the operator. The [second run](contention-20261222-14.json) recorded 24 writes and 141 retries in 30.094 seconds. All report digests matched the [prior reference](history-20261221-03.json). The database passed its integrity check, had one released job and served a matching result after reopening.

Earlier runs before the wildcard update are retained for [history](history-20261222-07.json), [interruption](interruption-20261222-08.json) and [contention](contention-20261222-09.json). The first contention run had 165 retries and 24 successful writes. These are short single-machine exercises.

## Public packages and workspace matching

The [manifest benchmark](../../research/mark-6/manifests.mjs) used installed registry packages with name and version checks against the lockfile. The [record](manifests-20261222-11.json) includes input digests and absent optional dependencies. Only manifests were copied to a temporary Git repository. The surrounding workspace and labels were constructed for this test.

Initially `!packages/hold-*` caused the full workspace declaration to be rejected. After adding embedded wildcard support, the same test verified 75 package names, 56 included and 19 excluded memberships across two commits, with zero manifest gaps. The second revision added 35 and removed 40 manifests. A [regression test](../../tests/ingestion.test.mjs) checks segment boundaries, empty matches, negative patterns and overlapping prefix and suffix text.

The [offline tracing replay](public-flow-20261222-10.json) used [eight public packages and labeled paths](../mark-5/public-flow-labels.json). It matched 13 of 13 expected connections with no extras and seven of seven paths. This small labeled sample cannot establish general tracing accuracy.

## Regression checks

The [offline runner](local-20261222-06.json) passed type checking, the production build, 109 tests and 13 browser scripts. The runner started before the wildcard correction. After the correction a separate type check and full automated test run passed all 110 tests with zero skips, cancellations or failures. The ingestion browser check also passed again at desktop and mobile widths. The JSON records the original runner only.

## Release decision

Phase 1 remains open. The live Express request failed during DNS resolution of api.github.com with ENOTFOUND. Live revision sync, other provider permissions, independent company layouts, sustained load, operational disaster recovery, private access and hostile-source isolation still require evidence. This update covers local selected submodules and locally available standard LFS objects only. MARK_6B remains deferred.

## Reproduction

Use the installed project dependencies, default exclusions and a fresh output path per command. The history and contention runs require the three commits in the reference report. The manifest corpus varies with platform and optional dependencies.

```powershell
$run = [guid]::NewGuid().ToString('N')
node --import tsx --test tests/local-objects.test.mjs tests/ingestion.test.mjs
node --import tsx research/mark-6/manifests.mjs "validation/mark-6/manifests-$run.json"
node --import tsx research/mark-6/contention.mjs "validation/mark-6/contention-$run.json"
node --import tsx research/mark-6/ingestion.mjs "validation/mark-6/history-$run.json" 08cf689f13d147716be1819dbf0e901d06a91b1e
node --import tsx research/mark-6/interruption.mjs "validation/mark-6/interruption-$run.json"
node --import tsx research/mark-6/interruption.mjs "validation/mark-6/restore-$run.json" --restore
node --import tsx research/mark-5/public-flow.mjs "validation/mark-6/public-flow-$run.json"
node research/mark-5/verify-local.mjs "validation/mark-6/local-$run.json"
```
