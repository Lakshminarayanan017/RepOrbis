# MARK_5.6 public code graph

[MARK_5.7](graph-reuse.md) supersedes the scan limits, storage and method-resolution behavior described below.

Open [Account](http://127.0.0.1:4317/account), analyze a public GitHub URL, select a repository and choose **Code graph**. Starting the view requests a fresh scan. Switching away discards its result. [Files](discovery.md) still lets you inspect individual files outside the batch.

## How to read the graph

Larger violet dots represent files. Smaller dots represent named functions, methods, types and classes. Each group centers on one file. Distance is for layout only. Search by path or symbol and press Enter to center the first match. Select a node and use Neighbors to isolate its direct connections. Drag empty space to pan. Use the wheel or buttons to zoom. Follow a connection in the inspector or open the evidence line at the pinned commit.

- Defines records lexical containment within the closest represented declaration or file.
- Imports includes relative ES imports and re-exports under TypeScript bundler resolution. Type-only references can appear. Dashed links are literal CommonJS require candidates, including potentially shadowed calls.
- Calls identifies a direct identifier bound to one named function declaration with a body or a const function initializer. The extractor follows compiler aliases. It does not model runtime dispatch, assignment changes or general method calls. Unresolved counts include external targets.
- The separate repository map still uses package names. This scan cannot establish cross-repository execution or release safety.

## Scan limits

The public API checks the requested revision and its recursive tree, then downloads up to 96 JS/TS sources, 64 KiB each and 2 MiB total. It prioritizes src, lib and root index files over examples and tests. Four concurrent anonymous readers use commit-pinned raw GitHub URLs. Each file must match the Git blob size and ID. The server rechecks public visibility and repository identity before returning the graph.

The worker uses an in-memory compiler host without installed libraries, project plugins, project config or source execution. Its budget is 20 seconds and 256 MiB old generation. The network deadline is 75 seconds. A scan returns up to 2,200 nodes and 5,000 edges. Coverage lists failures, unsupported entries, omissions and unresolved references. Partial scans can miss relationships. There is no durable index or hostile-code sandbox. Private data stays out of scope.

[Verification](../../validation/mark-5/code-map.md)
