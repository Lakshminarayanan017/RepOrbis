# MARK_5.2 | RO-M5-20261220-03

Windows desktop, Node 24.24.0 for the TypeScript check and tests. The example generator also ran on Node 22.19.0, which emitted the experimental SQLite warning. Every input repository was created for validation. No company repositories were accessed.

[Usage](../../docs/mark-5/local-repositories.md) · [Local tests](../../tests/local.test.ts) · [Updated HTML](local-impact-20261220.html) · [Example inputs](local_example.py)

| Check | Outcome |
|---|---|
| TypeScript and full suite | Type check passed. All 14 tests passed, including the 10 earlier tests. The existing synthetic browser workflow passed. |
| Local rerun | All four local tests passed again after adding unresolved read locations. |
| Dirty working tree and pinned replay | An uncommitted change did not alter the result. Replaying the original pin after a new commit returned the same analysis. |
| Links and aliases | A named relative import alias resolved. A name match alone produced no confirmed paths. Two selected providers for one name and a conflicting exact version were rejected. |
| Direct field assignment | No confirmed read from a simple assignment. |
| Output | CLI accepted paths containing spaces. The report escaped markup. The specific test markers for ignored content, raw source text and root path were absent. |
| Revision comparison | Two exported paths to Order.currency disappeared. Order.total retained two static paths. The untyped legacy read remained unresolved. |

Reproduce with `node --import tsx --test tests/local.test.ts` and `node --import tsx apps/local/example.ts`. Tests cover small disposable repositories only. They do not establish enterprise accuracy, privacy, scalability or production readiness.
