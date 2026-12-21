# MARK_5.8 callback and call analysis

RO-M5-20261220-10 · 20 December 2026 · [User guide](../../docs/mark-5/callbacks.md) · [Previous scan](graph-reuse.md)

## Same-revision Express observation

The signed-out desktop app analyzed expressjs/express commit 43fca52d28a422c8be48fd489cbd4f2d6152bab6. Both runs parsed 142 eligible files under the same file and byte limits. The new extractor used a separate cache profile.

| Metric | MARK_5.7 | MARK_5.8 |
|---|---:|---:|
| Nodes | 362 | 3,347 |
| All links | 386 | 4,145 |
| Static call links | 28 | 305 |
| Unresolved calls | 11,417 | 11,140 |

The new run reported 497 CommonJS call candidates, included in unresolved calls. The candidate and static call filters were checked separately. More graph links include declarations and containment. Link growth does not establish precision or recall.

The [full Express graph](express-20261220.png) shows the actual public revision with grouping off. A second, signed-out browser session reopened the cached result after GitHub checks and verified 2,892 callback definitions. The 4,145 links comprise 3,205 definitions, 138 require candidates, 497 call candidates and 305 static calls. No graph entries were omitted. There were 267 unresolved imports.

The optional live test uses the running desktop server and GitHub. Run `node tests/express-browser.mjs` to check the current default branch. Set RO_CODE_PREVIEW to a new screenshot path for a later run. Counts may change when the branch advances.

| Primary unresolved reason | Sites |
|---|---:|
| Unknown receiver or member | 3,411 |
| Unresolved chain | 2,988 |
| Package or built-in | 1,935 |
| Unbound identifier | 1,834 |
| CommonJS candidate | 497 |
| Parameter or injected function | 368 |
| Mutable binding | 40 |
| Unresolved CommonJS | 37 |
| No unique implementation | 17 |
| Computed property | 8 |
| Dynamic require | 3 |
| Returned callable | 2 |

## Checks

Run from the project root with Node 24, Chrome and installed dependencies.

```powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vite/bin/vite.js build apps/web
node --import tsx --test "tests/*.test.ts" "tests/*.test.mjs"
node tests/graph-browser.mjs
```

All 30 automated tests passed. Five new cases cover nested inline callbacks, aliases, chained object calls, CommonJS assignments and forwarding, cycles, shadowing, conflicting exports, dynamic paths and bounded diagnostics. The synthetic browser check verified switching between 240 nodes and 33 visible nodes, opening unresolved diagnostics and the existing relationship filters.
