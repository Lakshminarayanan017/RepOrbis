# MARK_5.7 graph validation

RO-M5-20261220-09 · 20 December 2026 · [Scope and storage](../../docs/mark-5/graph-reuse.md)

Run from the project root using Node 24 with the installed dependencies and Chrome.

```powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vite/bin/vite.js build apps/web
node --import tsx --test tests/accounts.test.ts tests/discovery.test.ts tests/graph.test.ts tests/code-map.test.ts tests/graph-cache.test.ts
node tests/graph-browser.mjs
```

Type checking, frontend build, eleven automated tests and the Chrome check passed. In a simulated three-file repository, closing the app and reopening the database repeated neither the tree download nor source downloads. A quota error and final access denial both withheld the graph. Changing repository identity forced fresh downloads. A single-file edit reused two verified blobs, removed a stale method edge and matched the clean graph exactly. Calls through union and any receivers stayed unresolved. A source-only string was absent from the closed database.

The browser test used mocked network responses and 24 synthetic source files. It checked the saved graph indicator, a clean rebuild, 24 import links, 144 call links, graph navigation and the earlier explorer checks. These tests cover specific cases and do not measure general call-resolution accuracy.

## Live desktop verification

On expressjs/express commit 43fca52d28a422c8be48fd489cbd4f2d6152bab6, the signed-out desktop application parsed 142 of 142 eligible files, compared with 96 in the [previous run](code-map.md). It returned 362 nodes, 386 links, zero parse failures and zero omitted graph entries. Returning to Map and reopening Code graph showed Reopened verified graph and the same counts.

The Calls filter showed only 28 matching links. There were 267 unresolved imports and 11,417 unresolved call sites. These counts include external and unsupported references and calls without a represented enclosing function. The larger scanned file set prevents a direct accuracy comparison to the previous totals. Complete eligible file coverage does not establish complete call coverage.
