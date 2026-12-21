# MARK_5.9 public graph verification

RO-M5-20261221-11 · 21 December 2026 · [Guide](../../docs/mark-5/source-links.md) · [Previous run](callbacks.md)

## Same-revision Express comparison

The signed-out browser requested expressjs/express at 43fca52d28a422c8be48fd489cbd4f2d6152bab6 with jshttp/accepts selected alongside it. This was a fresh scan with 142 of 142 eligible files and zero omitted graph entries. The [browser capture](express-links-20261221.png) shows the require site in lib/request.js at line 16, the Express manifest and a candidate accepts manifest at 19db02a0. The installed version remains unknown.

| Measurement | MARK_5.8 | MARK_5.9 |
|---|---:|---:|
| Nodes | 3,347 | 3,531 |
| Links | 4,145 | 4,808 |
| CommonJS require candidates | 138 | 160 |
| CommonJS call candidates | 497 | 752 |
| Static call links | 305 | 305 |
| Unresolved imports | 267 | 245 |
| Unresolved calls | 11,140 | 11,140 |

The 663 additional links comprise 22 require candidates, 255 call candidates, 184 route registrations and 202 handler candidates. Call candidates remain unresolved. Registration counts include examples and tests. No runtime traces or labeled reference set were used, so precision and recall remain unmeasured.

| Path category | Static calls | Unresolved calls |
|---|---:|---:|
| Tests | 273 | 10,216 |
| Examples | 8 | 564 |
| Other source | 24 | 360 |

## Reproduction

Run from the root with installed dependencies, Node 24 and Chrome. The final command requires a running RepOrbis server on port 4317 and public GitHub access. It reads current default branches. Compare revisions before comparing results. Set RO_LINK_PREVIEW to a unique PNG path for a new capture.

```powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vite/bin/vite.js build apps/web
node --import tsx --test "tests/*.test.ts" "tests/*.test.mjs"
node tests/graph-browser.mjs
node tests/express-browser.mjs
```

Type checking, production build and all 34 automated tests passed. The live browser check verified the candidate provider link, Express route and callback filters, and rendering all 3,531 nodes with grouping disabled.
