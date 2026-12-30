# Phase 1 acceptance review, 30 December 2026

**Decision: keep Phase 1 open for external validation.** Local work started from b8b6ef6. No private customer data was connected. The [previous public and isolation measurements](review-20261230.md), [permission lab](permission-lab-hosted-20261230.md) and [token revocation and recovery evidence](recovery-20261230.md) remain separate.

## Latest measurements

| Area | Evidence | Scope |
| --- | --- | --- |
| Regression | TypeScript and Vite production build passed. The full Node run passed 143 of 143 tests in 130.79 seconds with no skips, cancellations or failures. | Windows and Node 22.19.0. Browser suites were not repeated in this pass. |
| [Access and recovery](controls-20261230-07.json) | 18 of 18 focused tests passed. All 20 input digests matched after the run. | Included in the full suite. Synthetic organizations and simulated GitHub requests. |
| [Directory changes](../../tests/directory.test.mjs) | One database handle removed the organization during an evidence read through another. The in-flight request returned 404 and both existing sessions then returned 401. Subsequent removal of an inherited grant limited the newly issued session. | Trusted directory snapshot input. Timeout, throttling, missing teams, duplicates, cycles, delayed snapshots and administrative holds were tested. |
| [Concurrent clients](concurrent-20261230-08.json) | Four clients each completed 180 publications over 60 seconds. All 720 duplicate submissions were rejected. The 95th percentile from claim to publication was 82 ms including a 10 ms simulated work delay. | One local coordinator, one index, paced submissions of prepared snapshots. No production throughput estimate. |
| [Local workspace reference](layout-local-20261230-09.json) | Four of four workspace memberships matched Git. No skipped manifests, missing or extra members. Replay and clean rebuild matched. | RepOrbis at b8b6ef6. |
| [Concurrent workflow](../../.github/workflows/concurrent.yml) | The overlap check accepted a synthetic 120,000 ms overlap, rejected 119,999 ms and rejected a workload of 1,079 jobs. | Local check of the workflow logic. Hosted jobs have no recorded run yet. |

## Outstanding evidence

1. Run the [hosted validation](../../research/mark-6/phase-1-validation.md) and inspect the two independent public layout reports, overlap and both worker reports. DNS resolution for github.com failed in the attached terminal. These checks can run from the public repository after the changes are pushed.
2. Validate concurrent remote workers against one controlled coordinator under load, network interruption and recovery. The hosted load jobs use independent indexes. The [earlier handoff](recovery-20261230.md) was sequential.
3. Validate a representative independently supplied enterprise layout and the real organization directory integration in an approved controlled environment. Synthetic membership loss and GitHub job token revocation answer different questions.
4. Complete the [private protocol](../mark-2/MARK_2-pilot-protocol.md) across applicable surfaces. Keep the [scenario coverage limits](controls-20261230.md) for UI, shared caches, logs, secret handling, exports, model paths and restore. The current pass extends RO-103 and RO-108 on the synthetic read service. It does not authorize a private connector. Security lead and data owner review is outstanding.

## Reproduction

```powershell
npm.cmd run build
node --import tsx --test --test-concurrency=2 "tests/*.test.ts" "tests/*.test.mjs"
```

Use the [workload guide](../../research/mark-6/phase-1-validation.md) for the additional measurements and fresh output paths.
