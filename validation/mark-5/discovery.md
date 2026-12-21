# MARK_5.5 discovery checks

RO-M5-20261220-07 · 20 December 2026 · Node 24 and installed Chrome. [Usage and limits](../../docs/mark-5/discovery.md)

From the project root:

```powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vite/bin/vite.js build apps/web
node --import tsx --test tests/accounts.test.ts tests/discovery.test.ts tests/graph.test.ts
node tests/graph-browser.mjs
```

Type check and build passed. All nine tests passed. Synthetic GitHub responses exercised public checks, denial before private reads, revision and tree matching, exclusions, truncation, file limits, corrupted blobs, parsed declarations, imports and literal require calls. The browser test used intercepted HTTP responses and passed file filtering, pinned line navigation, candidate selection and the previous map and mobile list checks. This run does not establish accuracy across real projects or performance at enterprise scale.

## Live desktop observation

After restart, the signed-out account page listed 216 files for expressjs/express at commit 43fca52d28a422c8be48fd489cbd4f2d6152bab6. It marked 142 files eligible for inspection. Opening lib/express.js returned nine declarations including createApplication, eight import or require entries and three relative candidates for application.js, request.js and response.js under lib. The line links used the same commit. Only that file was parsed during this check.
