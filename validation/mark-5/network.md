# MARK_5.14 network verification

RO-M5-20261221-16 · 21 December 2026 · [Guide](../../docs/mark-5/network.md) · [Previous run](workspace.md)

Type checking and production build passed. All 48 automated tests passed. The [captured overview](network-20261221.png) shows the expanded four-repository synthetic example with 237 nodes and 529 links. These counts include definitions and tentative connections.

The HTTP filter showed 32 request sites and 24 unique routes. Checkout and subscriptions shared eight payment routes. Tests covered default GET, explicit POST, shadowed fetch, unsupported paths, dynamic options, duplicate routes, body exclusion and isolation from impact computation. Chrome verified search, zoom and reset, following a request to a registration, switching views, and dialog width at 390 pixels. The controlled graph and workspace browser suites also passed.

## Synthetic browser benchmark

The [benchmark script](../../research/mark-5/network-benchmark.mjs) used headless Chrome 159.0.8154.108 at 1440 × 900. Four generated repository graphs each had 2,500 nodes and 5,000 links. Discovery was simulated. The network view sampled background edges at stride two while retaining the selected node's incident links.

| Measurement | Observed |
|---|---:|
| Open overview after workspace assembly | 749 ms |
| Median of 12 alternating zoom and fit actions | 114 ms |
| Minimum and maximum | 91–149 ms |

Raw action times in milliseconds were 149, 113, 115, 126, 117, 122, 112, 91, 104, 118, 108 and 109. Each timing includes Playwright interaction, the UI state check and two animation frames. This single run excludes source download and parsing and cannot predict frame rate or production latency.

The GitHub probe returned EACCES in the managed environment. No live repository accuracy result is available. Private repository access remains disabled.

## Reproduction

Use Node 24, Chrome and installed dependencies. Regenerate the example before building. Run the final two checks with the local server already listening on port 4317. Set RO_NETWORK_PREVIEW to a fresh PNG path for another capture.

```powershell
node apps/worker/build-shop-example.mjs
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vite/bin/vite.js build apps/web
node --import tsx --test "tests/*.test.ts" "tests/*.test.mjs"
node tests/graph-browser.mjs
node tests/workspace-browser.mjs
node tests/network-browser.mjs
node research/mark-5/network-benchmark.mjs
```
