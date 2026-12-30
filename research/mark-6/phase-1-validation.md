# Organization and concurrent validation

From the project root with locked dependencies, Node 22.19.0, Python and Git, run the following commands with default path exclusions. Reports contain synthetic counts, timings, public revisions or file digests. Use unique output names.

```powershell
$run = [guid]::NewGuid().ToString('N')
npm.cmd run verify:controls
npm.cmd run verify:concurrent -- "validation/mark-6/concurrent-$run.json"
node --import tsx research/mark-6/public-layouts.mjs "validation/mark-6/layout-$run.json" local .
```

The [focused runner](controls.mjs) covers the permission lab, revocation, directory, tenant and worker suites. The [load drill](concurrent.mjs) sends four simultaneous HTTP clients to a loopback coordinator. Each batch contains twelve unique workspaces derived from three known snapshots. Clients claim tasks, return the prepared snapshot and attempt duplicate publication. The coordinator verifies the snapshot digest. Each batch checks the published revision and contents independently. A passing run requires all clients to participate, one revision per workspace, no accepted duplicates and at least half the scheduled batches. The target pace is twelve publications per second. The test does not measure repository parsing throughput.

## Hosted execution

On the public RepOrbis default branch, run **Actions > RepOrbis Phase 1 concurrent validation > Run workflow**. The [workflow](../../.github/workflows/concurrent.yml) uses no customer credentials. Download the three result artifacts from the same run. Check that revision.txt agrees across all three. Rerun all jobs together if the runner queue prevents overlap.

- Two hosted jobs each run three minutes of load with their own coordinator and synthetic index. East and west are labels only. The overlap job checks that the two load intervals share at least 120 seconds and that each processed at least 1,080 workspaces. These are drill thresholds. They do not define a production service level.
- The layout job also runs the focused suites and fetches public React v18.3.1 and Vue v3.5.13 without working trees. The [Git reference](public-layouts.mjs) compares every direct packages/*/package.json parent with the corresponding root workspace membership. It requires known anchors, checks cache reuse and verifies a clean rebuild. Review gaps and skipped manifests separately. A successful selected-path comparison does not imply complete coverage of other patterns or enterprise layouts.

These independent hosted jobs cannot test concurrent remote clients sharing one stateful coordinator. That requires a controlled network deployment. Do not expose the HTTP fixture service publicly.

## Pilot review

The [private protocol](../../validation/mark-2/MARK_2-pilot-protocol.md) requires the designated security lead and data owner to approve the scope before a private connection. Record scope, region, retention, flow, minimum permissions and emergency cutoff in the organization's own review system. Keep personal identifiers, credentials, private repositories and signed records out of this public project. Only non-sensitive acceptance conclusions belong here.
