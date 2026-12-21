# MARK_5.10 folder layout and call checks

RO-M5-20261221-12 · 21 December 2026 · [Guide](../../docs/mark-5/folders.md) · [Previous public scan](source-links.md)

## Measured locally

Type checking, production build and 37 automated tests passed. A separate Chrome test passed using a synthetic 24-file project across four folders. Its [folder preview](shop-folders-20261221.png) shows 240 nodes and 384 links. Browser assertions cover switching layouts, zooming into src/, keeping the node count, collapsing to 33 visible nodes, filtering, package evidence and navigation. The layout test checks reproducibility and containment on 0, 1, 12 and 192 files.

The 16 hand-written sites in tests/resolution.test.mjs require eight exact same-file targets and eight abstentions. Each is checked individually. All eight targets matched and all eight abstentions held. A separate two-file test rejected an accidental cross-script global. This is regression coverage on known examples. No estimate of production precision or recall follows from it.

## Public verification pending

The first live check timed out after 150 seconds waiting for discovery. Public analysis returned no revision for either expressjs/express or jshttp/accepts. The test now checks the public review response before requesting discovery. The retry stopped with the explicit unavailable-revision message. No new Express counts were measured. Recheck public access and compare commit IDs before using the previous baseline.

## Reproduction

Use Node 24, installed dependencies and Chrome from the project root. Set RO_FOLDER_PREVIEW to a new PNG path to capture a browser run.

```powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vite/bin/vite.js build apps/web
node --import tsx --test "tests/*.test.ts" "tests/*.test.mjs"
node tests/graph-browser.mjs
```

For the separate public check, start the server on port 4317 with `node --import tsx apps/api/start.ts` if needed. Run `node tests/express-browser.mjs` with public GitHub connectivity.
