# MARK_5 local validation through 5.22

21 December 2026 · [Feature guide](../../docs/mark-5/pre-mark-6.md) · [Local test record](local-20261221-59.json) · [Revision comparison preview](changes-20261221-61.png)

## Release assessment

The Windows build passed type checking and production bundling. All 96 automated tests passed with zero skips, cancellations or failures. All 12 offline Chrome scripts passed. The [runner](../../research/mark-5/verify-local.mjs) records exit codes and elapsed times. The Go and C# script exercises both languages. The shared language harness is a helper, not a separate test.

**Live ingestion remains unverified.** The opt-in [Express and accepts check](../../tests/express-browser.mjs) first encountered a missing local listener. With the API listening on loopback, the page loaded but the public review returned no Express revision. A direct Node request to api.github.com returned ENOTFOUND. No live change or GitHub timing result is claimed. The network overview browser check now runs against the local Fastify app without a pre-existing server.

## Public source regression results

| Input | Selected calls matched | Other evidence |
|---|---:|---|
| Published JS packages [A](public-flow-20261221-60-labels.json), [B](public-flow-20261221-60-second.json), [C](public-flow-20261221-60-holdout.json) | 25/25 | 14/14 selected paths. Zero extra package calls in the labeled groups. |
| [Python](python-calls-20261221-56.json) | 47/47 | 311 reported, 1,308 unresolved |
| [JDK](java-calls-20261221-57.json) | 26/26 | 66 reported, 179 unresolved. Three ambiguous overload sites withheld. |
| [Spring Boot](spring-calls-20261221-58.json) | 26/26 | 26 reported, 32 unresolved. No false HTTP route on the two negative mapping cases. |
| [Go path package](typed-20261221-54.json) | 10/10 | 10 reported, 7 unresolved |
| [C# Version class](typed-20261221-54.json) | 22/22 | 22 reported, 54 unresolved |

These counts describe selected source locations. Unresolved calls can include methods outside the supplied files. Extra edges outside the labeled set have not all been judged. These counts cannot establish whole-repository precision, recall or runtime accuracy.

The [original JS holdout](public-flow.md) missed realImport. The current scanner recognizes the callable binding of a constant constructed with literal Function arguments without executing it. Earlier reruns [A](public-flow-20261221-47-labels.json), [B](public-flow-20261221-47-second.json) and [C](public-flow-20261221-47-holdout.json) agree with the final rerun after argument shape tracking. Sample C now serves as a regression set.

The [Go and C# benchmark](../../research/mark-5/typed-calls.mjs) uses source listings from [path.go](https://go.dev/src/path/path.go), [match.go](https://go.dev/src/path/match.go) and [Version.cs](https://source.dot.net/System.Private.CoreLib/src/libraries/System.Private.CoreLib/src/System/Version.cs.html). The benchmark passes the files through the public scanner with simulated GitHub transport. [Run 49](typed-20261221-49.json) matched 30 initial labels and reported two more C# calls. Manual inspection confirmed both ToString overload delegations. [Run 52](typed-20261221-52.json) added them as regression labels. [Run 54](typed-20261221-54.json) verified the same inputs with Go argument counts enabled. No invalid files, failed downloads or omissions occurred on these three inputs. These are normalized source listings, not pinned Git checkouts.

## Workflow checks

- [Go and C# tests](../../tests/typed.test.mjs) cover scope collisions, overloads, shadows, malformed files, comments, literal strings, dynamic mappings and missing PowerShell. [Browser checks](../../tests/typed-browser.mjs) follow a JavaScript request through a route, handler and two more calls in each language, then inspect pinned links and mobile width.
- [Change and sync tests](../../tests/revisions.test.mjs) check definition changes, parameter shape, ambiguous routes, cycles, identity changes, withheld access, mismatched revisions and cancellation. The [browser test](../../tests/revisions-browser.mjs) changes a route in one of two repositories. One graph and one verified blob were reused. The previous route and caller retained their original pins. The second sync reused both graphs and found no changes. The initial 390 px viewport check exposed 14 px of scroll overflow. Moving padding into the inner container fixed it.
- The [question evaluation](../../research/mark-5/questions.mjs) covered 24 supported questions and eight unsupported ones. [Run 53](questions-20261221-53.json) classified 29/32 correctly and withheld three supported questions. After adding examples for those phrasings, [run 55](questions-20261221-55.json) matched all 32. This is a tuning result. The separate browser check validated a four-step reverse path, its source citation and clearing old claims after an unsupported deployment question.

## Repeat from the project root

Use a fresh output suffix. The local suite needs installed dependencies, Chrome, Python, JDK 17 and PowerShell 7 with Roslyn. Follow the [Python](python.md) and [Java](java.md) records for the external benchmark versions and source archives. The local regression suite excludes live GitHub traffic.

```powershell
$run = [guid]::NewGuid().ToString('N')
node research/mark-5/verify-local.mjs "validation/mark-5/local-$run.json"
node --import tsx research/mark-5/questions.mjs "validation/mark-5/questions-$run.json"
node --import tsx research/mark-5/python-calls.mjs "validation/mark-5/python-calls-$run.json"
node --import tsx research/mark-5/java-calls.mjs "validation/mark-5/java-calls-$run.json"
node --import tsx research/mark-5/spring-calls.mjs "validation/mark-5/spring-calls-$run.json"
foreach ($sample in 'labels','second','holdout') {
  node --import tsx research/mark-5/public-flow.mjs "validation/mark-5/public-flow-$run-$sample.json" "validation/mark-5/public-flow-$sample.json"
}
```

For Go and C#, put the three linked source listings in a temporary directory outside the repository. Retain blank lines and source indentation, remove page headers, line numbers and link markup, use UTF-8 with LF endings and a final newline. Set RO_TYPED_SOURCES to that directory. Compare the three hashes with run 54 before interpreting line-based results. The upstream listings may change.

```powershell
node --import tsx research/mark-5/typed-calls.mjs "$env:RO_TYPED_SOURCES" "validation/mark-5/typed-$run.json"
```

For a live check, run `npm.cmd start` and then `node --import tsx tests/express-browser.mjs` from another terminal with public GitHub access. A successful live check is still required before claiming end-to-end GitHub validation. No MARK_6 deployment, private pilot or enterprise security sign-off is implied.

