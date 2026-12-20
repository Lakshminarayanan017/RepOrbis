# MARK_3 | Architecture checks

20 December 2026 · Local design validation · **12 checks passed**

The [test runner](check_contracts.py) loads the [OpenAPI document](../../docs/mark-3/openapi.yaml), [SQLite schema](../../docs/mark-3/reference.sql) and [synthetic exchange](example.json). It creates an in-memory database for each storage test. The exchange includes one request, a partial page and two separately retrieved evidence records. The sample profile deliberately maps the client type package to the supplied payments revision. No private repository or deployment was used.

| Checks | Observed result |
|---|---|
| OpenAPI document, request, page and evidence | Specification validated. The example matched the schemas and every cited ID resolved to a supplied range. |
| Partial results and pagination | Contradictory scope, missing ambiguity evidence and invalid cursor combinations were rejected. Well-formed complete and paginated shapes were accepted. |
| Exposure and path | Running exposure without evidence failed validation. A disconnected path, changed generation and excessive depth were rejected. |
| Storage identity | Cross-tenant and cross-generation proof references failed. A resolved claim without a target and an invalid line range were rejected. |
| Reverse traversal | The fixture returned checkout and pay, excluding the candidate legacy reference. The additional contract evidence was persisted. |
| Publication | An unvalidated receipt and pointers without receipts were rejected. A validated publication succeeded. |

## Reproduce

From the project root in an isolated Python environment, install the tested dependencies and run the suite.

```sh
python -m pip install openapi-spec-validator==0.7.2 jsonschema==4.26.0 PyYAML==6.0.5
python -B validation/mark-3/check_contracts.py
```

The recorded run used Python 3.10 and SQLite 3.35.5 on Windows. The cases check reference constraints and wire examples. They do not exercise a running HTTP service, parse the supplied TypeScript, prove permission enforcement, verify real attestations or test publication under process loss. Stronger exposure requires evidence IDs in the response schema. Authenticity and sufficiency of those records belong to the application verifier. The [delivery plan](../../docs/mark-3/delivery.md) defines the follow-up work.
