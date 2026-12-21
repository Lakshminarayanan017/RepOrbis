# MARK_5.19B Java tracing validation

The [Java implementation](../../docs/mark-5/java.md) was checked against real JDK and Spring Boot source and a synthetic two-repository Spring application.

## JDK source measurements

The [benchmark](../../research/mark-5/java-calls.mjs) reads Optional, Objects, ArrayList and Math from the local JDK 17.0.11 source archive. Each label checks that a call at a specific file and line has an edge to the expected declaration file and line. All four runs used the same four input hashes.

| Run | Change | Selected calls matched | Links emitted | Unresolved calls |
|---|---|---:|---:|---:|
| [39](java-calls-20261221-39.json) | Baseline | 22/26 | 50 | 195 |
| [40](java-calls-20261221-40.json) | Resolve qualified static calls | 25/26 | 66 | 179 |
| [41](java-calls-20261221-41.json) | Point to method signatures below annotations | 26/26 | 66 | 179 |
| [45](java-calls-20261221-45.json) | Recheck after superclass support | 26/26 | 66 | 179 |

All four runs withheld links at the three ambiguous Math sites. The signature correction moved the Optional.ofNullable target from the annotation at line 125 to the signature at line 126. Run 41 recorded zero invalid files and zero omissions.

These labels were used during development. The benchmark checks for the expected edge and does not rule out extra edges at the same site. The other emitted links and unresolved calls have not been individually adjudicated. The result cannot establish overall precision or recall.

## Spring Boot source measurements

The [Spring benchmark](../../research/mark-5/spring-calls.mjs) reads BasicErrorController, AbstractErrorController, ErrorProperties and GraphQlRSocketController from the Spring Boot autoconfigure 3.5.3 source archive in the local Maven cache.

| Run | Change | Selected calls matched | Links emitted | Unresolved calls |
|---|---|---:|---:|---:|
| [43](spring-calls-20261221-43.json) | Baseline | 16/22 | 16 | 42 |
| [44](spring-calls-20261221-44.json) | Include immediate superclass candidates | 22/22 | 26 | 32 |
| [46](spring-calls-20261221-46.json) | Check four additional parameter helper calls | 26/26 | 26 | 32 |

The six original misses involved inherited status, error attribute and view resolution methods. The four extra labels in run 46 were added after inspecting the result, so they are regression checks. No run emitted an HTTP route for the configurable error mapping or RSocket message mappings. The 32 unresolved calls still need separate review.

## Application and regression checks

The production build passed. The automated suite passed 87 of 87 tests with zero skips. [Java tests](../../tests/java.test.mjs) cover mixed-language flow, reverse impact, inheritance, ambiguous targets, shadowing, dynamic routes, malformed source and unavailable Java tooling.

The [Java browser check](../../tests/java-browser.mjs) and [Python browser check](../../tests/python-browser.mjs) passed outline, route, flow, pinned source and mobile checks. The [Java preview](java-20261221-42.png) shows fixture data. The GitHub responses were simulated. A live public Spring application remains unverified.

## Reproduce in PowerShell

Run from the project root with dependencies installed, a browser available for the browser tests, and JAVA_HOME pointing to the JDK with lib/src.zip. Python reads both archives. The Spring check requires the Maven sources artifact `org.springframework.boot:spring-boot-autoconfigure:3.5.3:jar:sources` in the default local cache. Compare input hashes with runs 45 and 46 before interpreting line-based results.

```powershell
npm.cmd run build
node --import tsx --test --test-concurrency=2 "tests/*.test.ts" "tests/*.test.mjs"
$run = [guid]::NewGuid().ToString('N')
node --import tsx research/mark-5/java-calls.mjs "validation/mark-5/java-calls-$run.json"
node --import tsx research/mark-5/spring-calls.mjs "validation/mark-5/spring-calls-$run.json"
$env:RO_JAVA_PREVIEW = "validation/mark-5/java-$run.png"
node --import tsx tests/java-browser.mjs
node --import tsx tests/python-browser.mjs
```
