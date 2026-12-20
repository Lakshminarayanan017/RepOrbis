# MARK_5.4 graph validation

Run RO-M5-20261220-06 on 20 December 2026. [Graph guide](../../docs/mark-5/graph.md) and [synthetic desktop preview](graph-20261220.png).

From the project root with Node 24, installed dependencies and Chrome:

```powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vite/bin/vite.js build apps/web
node --import tsx --test tests/graph.test.ts tests/accounts.test.ts
node tests/graph-browser.mjs
```

Type checking and build passed. Seven tests passed across graph traversal, layout, account flows and public access boundaries. Chrome passed at 1440 × 900 and 390 × 840 with intercepted responses. Six synthetic repositories exercised selection, six manifest links for three direct connections, filtering, zoom and fit controls, keyboard search, indirect impact, a missing manifest, mobile list width, closing and reopening. A separate Fastify injection check returned 200 for all generated assets and 404 for missing.js and test.txt.

The fixture checks UI behavior. They do not measure real-world dependency recall or production provenance.

## Live public check

After restarting the desktop server, the VS Code integrated browser loaded the account page signed out. Pasting expressjs/express, jshttp/accepts and jshttp/negotiator as GitHub URLs produced three readable root manifests. Selecting negotiator displayed one direct connection and two potential consumers, including the indirect path express → accepts → negotiator. This observation depends on the repositories' default branches at the time of the check.
