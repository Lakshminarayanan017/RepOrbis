# MARK_5.19A Python verification

21 December 2026 · [Guide](../../docs/mark-5/python.md) · [Previous stage](events.md)

## Real Python source

The [call-site benchmark](../../research/mark-5/python-calls.mjs) checked nine installed files. The reference set contains 19 calls in CPython 3.10.0, 23 in Requests 2.32.5, three in FastAPI 0.139.0 and two in Flask 3.1.2. Each label fixes a caller file, call line, target file and declaration line. The reports include source digests and the individual checks.

| Run | Selected targets found | Call links emitted | Unresolved calls | Omitted entries |
|---|---:|---:|---:|---:|
| [35](python-calls-20261221-35.json) | 47/47 | 308 | 1,281 | 30 |
| [36](python-calls-20261221-36.json) | 47/47 | 311 | 1,308 | 0 |

The second run adds separate scopes for lambdas and comprehensions. Three more calls gained targets, and 27 previously skipped calls were classified as unresolved. Both runs parsed all nine files. These checks measure presence of selected links. The remaining emitted links were not independently labeled, so overall precision and recall are unknown. The installed sources did not exercise live GitHub access.

## Mixed-language validation

The production build and all 83 automated tests passed with zero skips. Python, Request flows and Services passed in headless Chrome. [Run 38](python-20261221-38.png) verifies that the workspace header separates the HTTP match from package and messaging counts.

The [fixture](../../tests/python-fixture.mjs) simulates public repository metadata, trees and blobs for a JavaScript client and a mixed Python and JavaScript provider. Both have no root npm manifest. The [integration tests](../../tests/python.test.mjs) check verified discovery, offsets, both layouts, import candidates, incoming impact, shadowing, invalid syntax, Flask aliases, callbacks and fallback when the interpreter is missing.

The initial Chrome check exposed a layout assumption that file IDs were contiguous. Using actual node IDs fixed the crash. [Run 37](python-20261221-37.png) shows the resulting path from fetchOrder through a parameterized route to get_order, load and normalize. The [browser suite](../../tests/python-browser.mjs) checks the outline, two route-related edges, the matching HTTP consumer, the pinned store.py line 4 link and mobile width. Browser requests use local injection and simulated GitHub responses.

## Reproduction

Run from the repository root using Node 22.19.0, Chrome, Python 3.10 and locked npm dependencies. The benchmark additionally requires the listed source versions in the interpreter's standard library and site-packages directories. Compare input digests before comparing line-based scores. Set RO_PYTHON_PREVIEW to a fresh PNG path to capture a new image.

```powershell
npm.cmd run build
node --import tsx --test --test-concurrency=2 "tests/*.test.ts" "tests/*.test.mjs"
node --import tsx tests/python-browser.mjs
node --import tsx tests/flow-browser.mjs
node --import tsx tests/services-browser.mjs
$run = [guid]::NewGuid().ToString('N')
node --import tsx research/mark-5/python-calls.mjs "validation/mark-5/python-calls-$run.json"
```
