# MARK_5.15 Services verification

RO-M5-20261221-17 · 21 December 2026 · [Services guide](../../docs/mark-5/services.md) · [Previous run](network.md)

## Automated checks

Type checking and the production build passed. All 55 automated tests passed with zero skips. The [Services tests](../../tests/services.test.mjs) covered malformed contracts, reference exclusion, parameter matching, ambiguous registrations and Prisma call attribution. A chain with reads six and seven calls from its handler returned only the first read and flagged truncation. Two documents with 252 operations each retained 250 apiece and reported four omissions.

## Synthetic workspace

Headless Chrome opened the four-repository shop example at 1460 × 980. The [existing preview](services-20261221.png) illustrates the evidence panel. The [browser test](../../tests/services-browser.mjs) checked the following results.

| Check | Observed |
|---|---|
| Operation status | 31 paired, 1 contract only, 1 route only, 0 ambiguous |
| Initial evidence | Two possible consumers, a payment.findMany read and an auditEvent.create write |
| Pagination | 30 rows on page one, 3 on page two, Next disabled at the end |
| Filters | Ambiguous cleared the evidence panel. Contract only found voidPayment. Route only found requestRefund. |
| Search | Payments listed nine operations. Searching all services for authorizeCard returned one. |
| Mobile | At 390 × 844 the selected operation view fit the viewport without horizontal overflow. |

The first browser attempt timed out connecting to port 4317. Both the Services and general demo browser suites passed using [Fastify injection](../../tests/route-demo.mjs) with external requests blocked. This checks the built UI and local application responses. It leaves network connectivity, live GitHub scans, deployed routes and actual database activity unverified.

## Reproduction

Use Node 22.19.0, installed dependencies and Chrome. Run from the project root. The browser checks use the built assets and require no running server.

```powershell
npm.cmd run build
npm.cmd test
node --import tsx tests/services-browser.mjs
npm.cmd run test:browser
```

For a new screenshot set RO_SERVICE_PREVIEW to a fresh PNG path before running the Services browser test.
