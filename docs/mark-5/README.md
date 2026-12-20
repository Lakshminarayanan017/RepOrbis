# MARK_5 | Local impact explorer

For the separate MARK_5.2 scanner see [local Git onboarding](local-repositories.md). The browser demo described below remains synthetic.

This is a synthetic service-owner investigation. A full-stack demonstration exercises parts of A–C in the [task list](../mark-4/backlog.csv). The [first build specification](../mark-4/first-build.md) remains the acceptance target.

## Run on the desktop

Use Node 24, Git and Python 3.10 or later. The Windows command for Python must be python. Use python3 on Linux. From the project root run the following commands. Skip installation if node_modules is already present.

```powershell
npm.cmd ci --ignore-scripts --workspaces=false
npm.cmd start
```

Open [the local explorer](http://127.0.0.1:4317) after the URL prints. Stop with Ctrl+C. Startup runs type checks and builds the UI. The project uses one root lockfile and relative imports because this Windows environment refused workspace symlinks. A clean installation on a second system remains to be verified.

## MARK_5.1 storage and refresh

The first launch indexes all three profiles in a child process before listening. The desktop keeps the resulting synthetic source excerpts and history in `%LOCALAPPDATA%\.reporbis\synthetic-v1.sqlite` by default. If LOCALAPPDATA is absent, the base directory is the home folder. Set REPORBIS_DATA_DIR to a separate local directory to start with an isolated database. Keep this directory outside the project and do not share it across computers.

Subsequent launches can serve the last published reports while the [scheduler](../../apps/worker/scheduler.ts) checks the analyzer and fixture fingerprint. Unchanged completed profiles skip indexing. Run `npm.cmd start -- --refresh` with the previous server stopped to request another revision. A rebuild regenerates all synthetic inputs. It does not monitor local working trees. Reports can be replaced independently across the three profiles.

The [worker](../../apps/worker/run.ts) has a 90-second deadline. Each profile has a two-minute lease. The scheduler retries a failed batch up to twice, retaining completed profiles. A replacement process waits for abandoned leases to expire. A failed refresh leaves the prior report readable with a stale warning. Retry after checking Python, Git, disk space and permissions. If a snapshot fails receipt verification the API withholds it. Preserve the affected files for diagnosis and use a separate empty data directory for a fresh synthetic run.

## Investigate a proposed field removal

1. Start with the pinned payments field. Read the path from checkout through pay to Payment.amount_cents. Open each node to inspect its declaration. Use the unresolved reference button to highlight the separate untyped access.
2. Click Investigate with the current name. Select decoy to see why matching field names cannot establish a consumer. Choose payments again to restore the original target.
3. Choose Typed read removed. The confirmed path disappears. Choose Package unbound to see the effect of missing package identity. Return to Pinned source to replay the original result.
4. Use Findings for a keyboard-accessible view of the path. Unknown deployment means the report supplies no evidence of a running version. A human must decide whether the change can proceed.

## Implementation boundaries

- [Worker](../../apps/worker/index.ts) reads blobs at fixed commits and builds a TypeScript compiler program over virtual source files. The adapter supports only the supplied manifest and small named function and interface examples. It skips route descriptors, uses no Tree-sitter pass and does no runtime inference. Incomplete analysis outside these fixtures is unmeasured.
- [Store](../../packages/core/store.ts) initializes version 1 using the MARK_3 schema. Each transaction writes the normalized rows, serialized snapshot, publication receipt, active pointer and job completion. Reads compare the payload digest to the receipt. Memory mode remains available to tests. Historical revisions have no automatic pruning. A digest check detects inconsistent records but cannot establish authenticity against a malicious database writer.
- [API](../../apps/api/server.ts) projects permitted proof before [traversal](../../packages/core/impact.ts). It validates the impact request and response against the design contract. The local labels endpoint adds permitted node names and unresolved locations. Pagination recomputes the walk against fixed inputs. General search pagination, bounded frontiers, multi-profile paths and all-route contract generation remain pending.
- [Interface](../../apps/web/src/main.tsx) uses React, local fonts and a compact CSS path diagram with a table. It displays the first witness in the synthetic scenarios. Multi-result navigation, side-by-side evidence, graph expansion and large graph rendering remain open. The angular mark and Rajdhani lettering are original styling choices for the demo.
- The loopback demo issues a synthetic bearer token to anyone opening its page. The policy tests inject simulated grants. There is no company authentication, connector or private access approval. Keep real data out of this build. F03 and the [pilot protocol](../../validation/mark-2/MARK_2-pilot-protocol.md) remain mandatory for a private pilot.

Next expand compiler fixtures, permission-change tests and recovery under sustained load before assessing C07. See the [MARK_5.1 run](../../validation/mark-5/recovery.md).
