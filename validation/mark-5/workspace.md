# MARK_5.13 workspace verification

RO-M5-20261221-15 · 21 December 2026 · [Guide](../../docs/mark-5/workspace.md) · [Previous run](package-calls.md)

Type checking and production build passed. All 46 automated tests passed. The single-repository graph check and the workspace Chrome check passed.

- The [controlled browser run](workspace-20261221.png) used generated JavaScript sources and simulated public responses. Four repositories produced three candidate crossings. The selected payments function had eight callers including six in three other repositories. The checkout and storefront evidence links pointed at their respective pinned revisions.
- The browser tested a three-step path, two lock conflicts, rejection of a denied provider and suppression of a mismatched revision. Unit tests covered a cycle with identical function and file names, npm v2/v3, aliases, linked entries, invalid ranges and malformed lockfiles. The ingestion fixture verified a pinned lock blob and checked that the registry URL stayed out of the response.
- The [local example](workspace-example-20261221.png) was separately opened on port 4317. The three displayed snippets matched the synthetic source. The dialog fit a 390 by 844 viewport. This was a width check, not a complete mobile accessibility review.
- Express and accepts both returned server network access denied. No live cross-repository accuracy or browser performance measurement was obtained. Private access remains disabled.

## Reproduction

Use Node 24, installed dependencies and Chrome. Regenerate the bundled example after changing the sample sources or extraction rules. Set RO_WORKSPACE_PREVIEW to a fresh path for a new controlled capture.

```powershell
node apps/worker/build-shop-example.mjs
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vite/bin/vite.js build apps/web
node --import tsx --test "tests/*.test.ts" "tests/*.test.mjs"
node tests/graph-browser.mjs
node tests/workspace-browser.mjs
```

The two browser tests serve the built assets through local test fixtures. For an independent check, start the server if needed and open the example linked in the guide.
