# MARK_6A · Phase 1 validation

21 December 2026 · [Usage and limits](../../docs/mark-6/phase-1.md) · [Previous release](../mark-5/pre-mark-6.md)

## What passed locally

The [local run](local-20261221-02.json) records successful type checking and production bundling, 105 passing automated tests with zero skips, and all 13 offline Chrome scripts passing. The [ingestion tests](../../tests/ingestion.test.mjs) cover subtree recovery and corrupt responses, membership and exclusions, cache integrity, lease replacement, interruption, access withdrawal, queue cancellation and LFS pointers. The [Files browser check](../../tests/ingestion-browser.mjs) confirms workspace membership, filtering, source inspection and a 390 px viewport with simulated GitHub responses. [Workspace preview](workspaces-20261221-01.png)

The first ingestion run failed to remove a test database on Windows because cleanup ran before the SQLite handle closed. Reordering the test cleanup fixed that failure. The recovery tests simulate interruptions, deadline expiry and competing connections. They do not measure distributed operation.

## Real Git history

The [history benchmark](../../research/mark-6/ingestion.mjs) pinned three committed snapshots of RepOrbis. For each revision it compared inventory paths and totals against git ls-tree, checked the reopened database against the first result, then rebuilt and compared the complete report. Between revisions it checked added, changed and removed counts against git diff-tree with rename detection disabled. [Raw measurements](history-20261221-03.json)

| Commit | Visible files | Added | Changed | Removed | Declared members | Reopen and clean parity |
|---|---:|---:|---:|---:|---:|---|
| c6a2080 | 99 | — | — | — | 4 | Passed |
| 60c4bfa | 179 | 80 | 15 | 0 | 4 | Passed |
| 08cf689 | 292 | 113 | 24 | 0 | 4 | Passed |

The three commits had no removals or manifest gaps. This is evidence from one local project. It does not establish performance across enterprise repositories.

The [process interruption drill](../../research/mark-6/interruption.mjs) ran a separate Node process against a temporary SQLite database. The child exited with code 77 after inventorying 08cf689 and before publishing it. The previous 60c4bfa payload remained intact. Early takeover was rejected. With the lease clock advanced artificially, the second attempt resumed the original pending commit and matched a clean rebuild. [Recorded outcome](interruption-20261221-05.json)

## Synthetic transport and capacity

The [tree measurements](history-20261221-03.json) simulated a truncated recursive listing. The fallback returned all 5,001 and 25,000 files in the first two cases. For 27,000 entries it returned 25,000 and reported the remaining 2,000 over the limit. These are inventory counts. The code graph still has a smaller analysis budget.

The [queue replay](../../research/mark-6/replay.mjs) issued 200 requests against Fastify with simulated GitHub responses over 25 rounds. Each round submitted six scans together, then denied and restored access. [Measured results](replay-20261221-04.json) show 125 successful burst requests, 25 expected HTTP 429 responses, 25 withheld responses and 25 successful post-restoration scans. The simulation used one file. It cannot establish throughput on real networks or large repositories.

## Phase 1 decision

**Keep Phase 1 open.** The local checks support continued development. No private pilot or production deployment is approved by these results.

| Gate | Evidence available | Remaining work |
|---|---|---|
| Source ingestion and snapshots | Local Git history, branch and tag resolution, public API simulations | Establish successful live GitHub scans and revision sync. Verify additional provider adapters and their permission boundaries. |
| Recursive discovery | Recovery by immutable subtree, repeated subtree reuse and explicit limits | Check large real repositories, rate limits and incomplete tree recovery. Submodule and LFS contents are not ingested. |
| Framework and workspace discovery | Selected npm, pnpm, Go and Maven patterns, framework hints | Measure false matches and omissions across independent company layouts and unsupported build systems. |
| Exclusions and access | Explicit path rules, policy cache separation, visibility rechecks | Verify policy changes across all surfaces including stored results. Private access needs its own [approval protocol](../mark-2/MARK_2-pilot-protocol.md). |
| Job recovery and integrity | SQLite receipts, retries at a pinned commit, lease tests, bounded public queue | Run sustained multi-process load, crash and restore drills. Public requests have no durable distributed queue. |
| Safe processing | Non-executing discovery, path limits, bounded reads and workers | Validate operating-system isolation and resource controls before accepting hostile repositories. |

Live public access remains unverified. Node could not resolve api.github.com in the development environment. Live checks must be reported separately from the offline results.

## Reproduction

From the project root with the dependencies described in the [previous validation](../mark-5/pre-mark-6.md), use the default exclusion policy. The history benchmark needs the specified commits locally. Each output path must be new.

```powershell
$run = [guid]::NewGuid().ToString('N')
node --import tsx research/mark-6/ingestion.mjs "validation/mark-6/history-$run.json" 08cf689f13d147716be1819dbf0e901d06a91b1e
node --import tsx research/mark-6/replay.mjs "validation/mark-6/replay-$run.json"
node --import tsx research/mark-6/interruption.mjs "validation/mark-6/interruption-$run.json"
node research/mark-5/verify-local.mjs "validation/mark-6/local-$run.json"
```

The shared runner automatically discovers new test files and offline browser scripts. It excludes the opt-in live Express check. For that check use a running local server with public GitHub access and run `node --import tsx tests/express-browser.mjs`.

