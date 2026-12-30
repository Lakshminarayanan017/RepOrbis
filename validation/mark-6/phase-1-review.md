# RepOrbis Phase 1 review

22 December 2026 · MARK_6A · [Inventory usage](../../docs/mark-6/phase-1.md) · [Provider and worker controls](../../docs/mark-6/providers.md)

## Decision

**Keep Phase 1 open.** Continue trusted, non-sensitive local evaluation. Live access, private repository permissions, runtime containment and independent deployment evidence remain unverified. MARK_6B is deferred.

## Regression results

The [full offline runner](local-20261222-25.json) passed type checking, the production build, 119 tests and 13 browser suites. Its automated test step ran before the last container and workspace tests were added. A subsequent type check and separate full test run passed 122 of 122 in 148.16 seconds with zero skips, cancellations or failures. The 119 and 122 counts overlap. The browser checks used simulated providers. The container checks exercised the launch arguments and bundled program on the host.

Both new CLI help commands ran successfully. The local inventory cache profile changed for workspace detection. Start with a fresh inventory after upgrading. Previous profiles remain stored separately.

## Evidence by acceptance area

| Area | Measured result | Remaining evidence |
| --- | --- | --- |
| Source ingestion and snapshots | Local Git pinning, cache and rebuild parity across [three revisions](history-20261222-20.json). Simulated GitHub and GitLab tests exercised visibility, identity and content checks. | [Live requests](live-20261222-26.json) for Express on GitHub and the GitLab CLI project both failed DNS resolution. Real revision sync, rate limits and permission changes remain open. |
| Recursive discovery | [Scale validation](scale.md) checked 100,000 paths, explicit omissions at 110,000 and clean rejection at 270,000. [Local object tests](local-objects.md) covered mapped submodules and verified LFS content. | Real large multi-repository histories, live truncated tree recovery, nested modules and remote LFS handling remain outside the validated scope. |
| Workspace discovery | [Mixed layout benchmark](layouts-20261222-28.json) checked npm, pnpm, Go, Maven, Gradle and .NET using a real temporary Git commit and simulated GitLab transport. Both found 9, 6 and 9 memberships across policy changes with no extras or misses. Unsupported dynamic Gradle settings produced a gap. | This is a constructed layout. Measure independent company repositories and unsupported build systems before making general accuracy claims. |
| Exclusions and access | [Ingestion tests](../../tests/ingestion.test.mjs) verified rejection after identity changes, cache eviction across policy namespaces, isolation of unrelated IDs and withheld evidence on early response paths. [GitLab tests](../../tests/gitlab.test.mjs) exercised denial, quota, tampering and cancellation. | No approved private pilot, live revocation, backup deletion or cross-process cache purge was demonstrated. Follow the [pilot protocol](../mark-2/MARK_2-pilot-protocol.md). |
| Job integrity | [Extended load](load-20261222-23.json) completed 120 publications across four Windows processes with 1,108 bounded retries in 126.494 seconds. All report digests matched. SQLite integrity and cache reuse passed. [Restore](restore-20261222-21.json) preserved an interrupted job. | These measurements cover one shared key and three small revisions on one machine. Long-running distributed operation, mixed enterprise load and operational disaster recovery remain unverified. |
| Safe processing | [Failure drills](faults-20261222-24.json) verified timeout, heap exhaustion and output overflow. [Container tests](../../tests/container.test.mjs) checked launch settings and executed the standalone bundle locally against a 292-file pin. | The [runtime probe](isolation-20261222-27.json) could not start Docker. Validate actual controls on a provisioned host before considering hostile sources. |

## Worker failure details

The [fault harness](../../research/mark-6/worker-faults.mjs) used the production supervisor and real SQLite claims with a disposable worker. Each failure occurred between acquiring the lease and publishing. Test thresholds were reduced for efficient reproduction.

| Induced condition | Test setting | Observed |
| --- | --- | --- |
| Blocked worker | 15 seconds | ETIMEDOUT |
| Retained JavaScript allocations | 64 MiB old space | V8 heap exhausted |
| Excess stdout | 16 KiB capture | ENOBUFS |

In all three trials the old report remained intact, early takeover failed, the second attempt recovered the intended pin and a clean rebuild matched it. SQLite integrity passed. The harness simulated lease expiry. It also checked that a sentinel environment variable stayed in the parent process.

## Reproduction

Use the project root and installed dependencies with default exclusions. Review the [scale commands](scale.md) and [prior validation](ingestion.md) for the earlier results. Use a fresh ID each time. The fault harness intentionally terminates child processes and was tested on Windows. Run it on a disposable test host. The live and isolation probes write evidence even when they return a nonzero exit status. Keep those results separate from offline test results.

```powershell
$run = [guid]::NewGuid().ToString('N')
node --import tsx research/mark-6/contention.mjs "validation/mark-6/load-$run.json" --extended
node --import tsx research/mark-6/worker-faults.mjs "validation/mark-6/faults-$run.json"
node --import tsx research/mark-6/layouts.mjs "validation/mark-6/layouts-$run.json"
node research/mark-5/verify-local.mjs "validation/mark-6/local-$run.json"
node --import tsx research/mark-6/live.mjs "validation/mark-6/live-$run.json"
node --import tsx research/mark-6/isolation.mjs "validation/mark-6/isolation-$run.json"
```

The [live probe](../../research/mark-6/live.mjs) requires network access to the public providers. It checks a GitHub parent and head, compares a replay with a clean graph and tests GitLab inventory replay at the same commit. The [isolation probe](../../research/mark-6/isolation.mjs) requires an approved local image and Docker. It inspects effective controls inside the container before running the pinned inventory. Neither probe passed on this host.
