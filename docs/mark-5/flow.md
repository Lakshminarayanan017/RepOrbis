# MARK_5.16 Request flows

Open [the local example](http://127.0.0.1:4317/account#flow-example) after starting RepOrbis. Choose **payment.findMany** to follow the Storefront request through Checkout into Payments. Expand a file and line to inspect its source. The example embeds synthetic lines. Public scans link to GitHub at the scanned revision.

## Investigate a change

1. Build a workspace graph and open **Services**. Choose **Trace this route** for a specific registration or **Request flows** to search the workspace by symbol, path or repository. A file origin represents calls at module scope.
2. Filter destinations by repository, symbol, **Read**, **Write**, **Gap** or **Code**. The numbered path shows one shortest route to the selected caller. A final database operation or unresolved request is a source site within that caller.
3. Disable **Include candidate links** to follow only directly resolved calls. A route can then have no visible path because Express handler bindings are candidates. To inspect direct calls inside a handler, choose its function as the origin.
4. Use [workspace impact](workspace.md) for incoming callers. Request flows follow outgoing links and leave impact calculations unchanged.

## Evidence and limits

Each link carries the existing scanner classification. [Package calls](package-calls.md) may include a matching lock version. [HTTP requests](network.md) require a unique literal method and path match. [Service ambiguity](services.md) blocks transitions through competing declarations or registrations. Unmatched requests, ambiguous targets and routes without linked handlers display gaps. Other unresolved calls are counted across the workspace and cannot all be attributed to individual paths.

Breadth-first traversal visits at most 500 distinct code nodes, including the origin. A warning appears when an additional target is skipped. Cycles and alternate paths to a visited node are collapsed. Hop order shows static reachability. It cannot establish runtime order, deployment identity, successful writes or the movement of particular values. Partial scans and unsupported request patterns can hide connections.

## Public package follow-up

The [published source benchmark](../../validation/mark-5/public-flow.md) extends the [package matching rules](package-calls.md). CommonJS candidates now include immediate calls on a literal root require and top-level var imports in the initial declarations whose other uses are exclusively direct calls. Reassignment, shadowing and indirect uses prevent that var inference. The resolver separates attached property metadata and JSDoc callback tags from competing exported function declarations. A new scan cache profile prevents reuse of earlier extraction results.

The benchmark still misses a dynamically constructed function. Treat an absent link as unknown. The next evaluation should use pinned, complete repositories and label HTTP handlers and data access independently of the scanner.

[Verification and reproduction](../../validation/mark-5/flow.md)
