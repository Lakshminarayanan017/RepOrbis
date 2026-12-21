# MARK_5.16 Request flow verification

21 December 2026 · [Guide](../../docs/mark-5/flow.md) · [Previous stage](services.md)

## RO-M5-20261221-18

The production build and all 61 automated tests passed with no skips. The [flow tests](../../tests/flow.test.mjs) include six checks for the new traversal.

| Case | Observation |
|---|---|
| Storefront browseCatalog | Reached 32 nodes in four synthetic repositories, including a Payments and Subscriptions cycle. Four write sites were visible. |
| Payment read | Ten links led to the caller of payment.findMany. Five were candidates, including two HTTP requests at Storefront line 12 and Checkout line 13. |
| Package calls | buyNow reached charge through checkout and payments. Disabling candidates left only the origin. |
| Missing and conflicting routes | Two request gaps retained their caller and source lines. Competing API declarations blocked both request and handler traversal. |
| Traversal limit | A 500-node cycle completed without truncation. Adding an unseen 501st node raised the limit warning. |
| Installed semver 7.8.6 | Static analysis of functions/valid.js and functions/parse.js located the call to parse on line 5 of valid.js. |

The [flow browser test](../../tests/flow-browser.mjs) and Services regression passed in headless Chrome. The [first capture](flow-20261221-18.png) exposed excessive spacing in the origin controls. The browser used local Fastify injection with external traffic blocked. The installed package check covers one real local call. Live GitHub accuracy, runtime routing and actual database activity remain unmeasured.

## RO-M5-20261221-19

After tightening the controls, the production build and both browser suites passed again. The [updated capture](flow-20261221-19.png) shows the expanded fetch source at 1440 × 960. Chrome also checked the flow view width at 390 × 844, candidate filtering, package evidence and re-entry from a selected service.

## Reproduction

From the project root with Node 22.19.0, installed dependencies and Chrome, run the following commands. To capture another preview, set RO_FLOW_PREVIEW to a fresh PNG path before the flow browser test.

```powershell
npm.cmd run build
npm.cmd test
node --import tsx tests/flow-browser.mjs
node --import tsx tests/services-browser.mjs
```
