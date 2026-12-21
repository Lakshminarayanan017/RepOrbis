# MARK_5.7 public graph reuse

In [Account](http://127.0.0.1:4317/account), analyze a public GitHub repository and open **Code graph**. Choose Calls, Imports or Definitions to narrow the map and inspector together. The selected node stays visible even if it has no matching links. Neighbors focuses on its direct connections. Search for a file or symbol to change the selection.

## Revision and access checks

The local server checks public visibility and resolves the commit to a tree on each scan. An exact match on repository ID, tree and extraction profile can reopen a saved graph. Line links use the requested commit. The server rechecks repository identity and visibility before serving any graph. Failed requests, rate limits and lost access block results. Previously displayed pages and local database contents are not automatically revoked.

Choose **Rebuild from source** to bypass both caches for the pinned revision. Run public analysis again to pick up a newer default branch commit.

## Storage and refresh

- The desktop server saves public graph facts including paths, names, line numbers and links in unencrypted public-graphs-v1.sqlite under the configured RepOrbis data directory, normally %LOCALAPPDATA%\.reporbis. The cache is shared by users of this local server. Graphs above 4 MiB, truncated GitHub trees and scans with unavailable source files are not saved. Other partial scans retain their coverage indicators.
- Startup and cache operations prune entries older than seven days and retain up to 24 graphs. This is a cache, not a permanent history or secure deletion facility.
- Verified source bytes are kept in server memory only, up to 12 MiB or 1,000 entries. A changed tree can reuse bytes by repository and blob ID. All selected files are parsed and resolved together again to catch changes in other files. Restarting clears this byte cache.
- Each batch considers up to 192 JS/TS files and 4 MiB total, with a 64 KiB file limit, 120-second network deadline and 30-second parser budget. Priority, graph limits and other scope restrictions follow the [original code graph](code-map.md).
- Property calls require one concrete declaration and a matching compiler-resolved receiver member. Union, intersection, any, unknown and generic parameter receivers stay unresolved. Static links cannot prove runtime dispatch.

[Validation](../../validation/mark-5/graph-reuse.md)
