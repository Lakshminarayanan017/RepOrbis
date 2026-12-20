# MARK_5 | Synthetic run RO-M5-20261220-01

Later work is recorded separately in the [MARK_5.1 recovery run](recovery.md).

Windows, Node 24.24.0, Git, Python 3.10, TypeScript 5.9.3, Chrome headless. [Desktop capture](impact-20261220.png) · [Setup](../../docs/mark-5/README.md)

## Reproduce from the project root

```powershell
npm.cmd run build
npm.cmd test
npm.cmd run test:browser
```

The recorded run executed the local TypeScript, Vite, Node test and browser entry points directly. The browser uses Chrome with Playwright request interception and Fastify injection. It exercises the built client and real server handlers without starting a listener. This does not verify network transport or live hosting.

| Check | Observed |
|---|---|
| Type check and Vite build | Passed, 31 modules transformed |
| [API and publication suite](../../tests/impact.test.ts) | 6 tests passed, 0 failed |
| [Browser workflow](../../tests/browser.mjs) | Passed at 1360 px with a 390 px viewport overflow check |
| [Baseline oracle](../mark-3/example.json) | Exact normalized page and source excerpts, one confirmed consumer, one ambiguous source, unknown exposure |
| Decoy, edited and unbound inputs | Zero confirmed consumers in each |
| Added cycle and second entry | Two paged results equal the full walk. Changed page size rejected on continuation |
| Restricted viewer and uncertain authority | Hidden evidence returned 404, unknown grant 503, revoked delivery 404, changed generation 409 |
| Failed store writes | Stale writer, missing proof and mixed revision rejected. Previous snapshot remained readable |

The first live browser run encountered a missing favicon and the local server was stopped by automatic review following an unrelated telemetry connection. The favicon route was added. The recorded successful run uses in-process requests. Fresh Linux installation, full browser revocation, process-kill recovery, paired-world side channels and all remaining [C07 checks](../mark-4/README.md) require independent evidence. No customer or production readiness claim follows from this run.
