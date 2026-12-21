# MARK_5.19B Java and Spring HTTP tracing

This extends the [Python tracing workflow](python.md) to Java. Set `JAVA_HOME` to a JDK 17 installation before starting the API. For a specific launcher set `REPORBIS_JAVA` to its executable path. The API tries that override first, then the JDK under `JAVA_HOME`, then `java` on PATH.

## Investigate a request

1. Open a Java file in **Files** and check its declarations and imports.
2. Select **HTTP routes** in **Code graph**. A route points to the mapping annotation. A method points to its signature.
3. In **Workspace → Services**, follow the caller through the route to the controller. Include candidates to see possible service and repository calls. Open the pinned source before relying on a candidate for an impact decision.

In the [test workspace](../../tests/java-fixture.mjs), a JavaScript request reaches `GET /orders/:id`. The controller calls an interface with one visible implementation. The service calls a declared repository method. The four links are candidates. Direct-only tracing stops at the caller.

## Interpretation and limits

The [worker](../../apps/worker/JavaGraph.java) uses the JDK parser on in-memory sources. It runs no project builds, annotation processors or repository code. The [resolver](../../apps/api/java.ts) uses package names, imports, method names and argument counts. It links local and qualified static calls directly when a unique declaration matches. Field calls remain candidates because the active Spring bean can depend on runtime configuration.

For local calls without a matching declaration, the resolver also checks the immediate superclass. Unique public or protected instance methods with a body appear as candidates. An ambiguous overload in the child blocks the fallback.

Spring support covers controller, service and repository roles, literal class prefixes, standard HTTP verb mappings and method-level RequestMapping with an explicit verb. Simple path variables such as `{id}` become `:id`. Dynamic mappings, path arrays and custom annotations are outside this pass.

Overloads with equal argument counts and multiple visible interface implementations can leave a call unresolved. Nested types, lambda bodies, generated CRUD methods and full Java type inference are outside coverage. A repository method link alone cannot establish which database operation ran.

The worker has a 30-second timeout, a 256 MiB Java heap limit and an 8 MiB output limit. Java shares the graph budget with other languages. A missing worker marks the scan incomplete and preserves other language results. Check failed files, omissions and unresolved calls before interpreting a missing path.

See the [measurements and reproduction steps](../../validation/mark-5/java.md).
