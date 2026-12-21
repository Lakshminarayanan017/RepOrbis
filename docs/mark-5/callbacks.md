# MARK_5.8 callbacks and CommonJS

Use [Account](http://127.0.0.1:4317/account) to analyze a public repository and open Code graph. The [MARK_5.7 storage and scope rules](graph-reuse.md) still apply. A new extraction profile prevents older graphs from masking changes to the parser.

## Inspecting a large graph

Group by file opens automatically above 1,000 nodes in All links. Select a file to expose its symbols and collapse unrelated files. Collapsed endpoints represent their containing file. The inspector shows the source line of each displayed connection. Graph totals include collapsed nodes and edges. Search for a symbol to expand its file. Turn grouping off for individual endpoints throughout the map.

- Callbacks shows definitions of inline functions passed as call arguments. An anonymous callback label uses its call site and one-based source position. A definition says where a callback occurs, not whether or when it runs.
- Calls shows supported static bindings. This includes selected const aliases, immediately invoked functions and object properties with function initializers. Chained calls require a receiver the compiler can resolve.
- Call candidates shows proposed CommonJS targets. Literal relative require paths can lead to default, named, shorthand, destructured and forwarded exports. Lookups stop at bounded depth. Repeated exports, shadowed require functions, runtime mutation and package resolution can prevent or invalidate matches. Dashed links remain candidates.
- Unresolved calls lists reason counts and up to three pinned examples per reason. Each unresolved call has one primary reason, including calls with CommonJS candidates. Import counts are separate. These are diagnostics rather than measurements of recall.

The graph limits are now 6,500 nodes and 14,000 connections. Coverage discloses omissions. Analysis remains public only, with one repository per code graph.

[Verification record](../../validation/mark-5/callbacks.md)
