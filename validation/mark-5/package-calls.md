# MARK_5.12 package call verification

RO-M5-20261221-14 · 21 December 2026 · [Guide](../../docs/mark-5/package-calls.md) · [Previous verification](source-impact.md)

Type checking and the production build succeeded. All 44 automated tests passed. Chrome passed the controlled graph flow. The [browser capture](package-calls-20261221.png) uses simulated public repositories and the implementation's source extractor.

- Checkout requested payments ^1.2.0. The simulated provider declared 1.4.0 and assigned run1 to exports.charge. The browser confirmed one candidate, linking the checkout call on line 10 and the provider definition on line 1 at their separate pinned commits.
- The next provider request returned HTTP 403. The browser verified that the prior pair of links disappeared.
- Tests exercised ES aliases, namespace and default calls, CommonJS destructuring, duplicate targets, incompatible and unknown ranges, nested package exclusion, source format mismatch and truncated trees. The API tests separately checked version comparison, network denial and private repository handling.

The restarted local server returned a network denial for expressjs/express and jshttp/accepts. A direct GitHub API probe returned EACCES. No live comparison, installed version proof or production accuracy measurement is claimed.

## Reproduction

Use Node 24, installed dependencies and Chrome. Set RO_PAIR_PREVIEW to a fresh PNG path for a later browser capture.

```powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vite/bin/vite.js build apps/web
node --import tsx --test "tests/*.test.ts" "tests/*.test.mjs"
node tests/graph-browser.mjs
```

The separate optional command `node tests/express-browser.mjs` needs a running server on port 4317 and public GitHub access. It checks repository discovery and package evidence. The controlled test above covers the function match.
