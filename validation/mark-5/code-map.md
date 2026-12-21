# MARK_5.6 graph checks

RO-M5-20261220-08 · 20 December 2026 · [Usage and limitations](../../docs/mark-5/code-map.md) · [Synthetic graph preview](code-map-20261220.png)

From the project root with Node 24, installed dependencies and Chrome:

```powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vite/bin/vite.js build apps/web
node --import tsx --test tests/accounts.test.ts tests/discovery.test.ts tests/graph.test.ts tests/code-map.test.ts
node tests/graph-browser.mjs
```

## Live public scan

The signed-out desktop scan of expressjs/express at 43fca52d28a422c8be48fd489cbd4f2d6152bab6 produced 297 nodes and 321 links. It parsed 96 of 142 eligible files with 46 outside the budget and zero parse failures. The graph included createApplication at lib/express.js line 36. There were 183 unresolved imports and 7,003 unresolved call sites, including external and unsupported references. These counts do not establish recall. The observation preceded a display-only change to distinguish repeated filenames.

Type checking, the production frontend build and all ten tests passed. The new API fixture resolved an aliased function across files while keeping a shadowed call unresolved. It covered malformed source, invalid blob contents, relative require candidates, a path containing a space and access revoked before returning results.

The Chrome test used intercepted requests and the real parser on 24 synthetic files. It rendered 240 nodes, used search to select a caller, followed its connection to the callee, filtered neighbors, zoomed and reset the view. Existing file explorer, repository graph and mobile list checks also passed. This does not measure enterprise recall or performance.
