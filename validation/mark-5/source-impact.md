# MARK_5.11 incoming dependency verification

RO-M5-20261221-13 · 21 December 2026 · [Guide](../../docs/mark-5/source-impact.md) · [Previous checks](folders.md)

Type checking and the production build passed. All 40 automated tests passed. The local account endpoint served the rebuilt application. The [browser capture](impact-20261221.png) shows a synthetic checkout project.

| Check | Observed |
|---|---|
| File cycle of 24 files | 23 distinct importers, 1 direct and 22 indirect |
| Filter and proof pagination | Found cart.ts, 22 steps, second page starts at step 11 |
| Function run1 | 6 callers, dispatch0 proof URL ends in the pinned checkout revision and src/checkout.ts#L9 |
| Mixed paths | Longer fully static route preferred, candidate-only descendants retained with actual evidence |
| Deep synthetic chain | 6,499 dependents from 6,500 nodes, complete path retrieved without recursion |

The browser used synthetic GitHub responses and actual extraction of generated TypeScript. The separate live browser run stopped during public revision discovery for expressjs/express. No live comparison or production accuracy claim is available. The synthetic chain checks traversal only. It does not measure browser frame rate.

## Reproduce

Run from the project root with Node 24, installed packages and Chrome. For a fresh screenshot set RO_IMPACT_PREVIEW to a new PNG path.

```powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vite/bin/vite.js build apps/web
node --import tsx --test "tests/*.test.ts" "tests/*.test.mjs"
node tests/graph-browser.mjs
```

Run `node tests/express-browser.mjs` separately with the server listening on port 4317 and public GitHub access. This checks public code graph availability. Trace impact interactions are tested in the controlled browser run.
