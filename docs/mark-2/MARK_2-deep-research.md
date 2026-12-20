# MARK_2 | Evidence for the RepOrbis architecture

**19 December 2026 · Second investigation · Decision record for MARK_3**

**Recommendation — start architecture design now.** The first deliverable should let a service owner inspect every known consumer of a proposed API change in one pinned, authorized workspace. Show the scope, supporting evidence, uncertain destinations and anything left unsearched. Extend the same investigation through a message broker and a data product. Keep release approval with the owner.

The strongest result concerns scale. On a synthetic 300,000-node graph, adding 6,000 links to a shared target increased the distinct three-step reverse result from 333 to 300,000. A three-hop limit alone cannot protect latency or make a result readable. The system needs explicit work limits, resumable enumeration and a compact first screen.

The [first investigation](MARK_2-investigation.md) examined GitNexus. This follow-up exercised independent lab programs, public TypeScript sources and synthetic workspaces. The [pilot protocol](../../validation/mark-2/MARK_2-pilot-protocol.md) still controls private-data access and customer evaluation. [Run log and reproduction guide](../../research/mark-2/README.md) · [Machine-readable measurements](../../validation/mark-2/results.json)

## 1. Product and engineering decisions

| Decision | Evidence and confidence | What could change the decision |
|---|---|---|
| Make deterministic symbol and relationship queries the first path for structural questions | Direct lookup recovered the correct file for 15 selected core exports. Whole-file ranking frequently preferred callers and tests. | Held-out multilingual code and ambiguous module names can expose additional resolver requirements. |
| Retain candidates when semantic tools disagree | An offline index returned two possible implementations where the live server returned one. | A build target or a verified runtime observation can disambiguate a specific execution. |
| Represent the workspace as typed edges with independent repository revisions | A synthetic three-boundary walk survived a cycle and excluded unsupported links. | Multiple simultaneous versions, customer forks and time-dependent routing require a richer state key. |
| Use indexed relational adjacency as the local reference implementation | SQLite was faster on each measured bounded query in this Node harness. | Concurrent users, larger results, graph algorithms and remote service latency require separate tests. |
| Keep the enterprise database selection open | Only two embedded engines were timed. | Benchmark PostgreSQL with policy enforcement and a server graph engine against the same tenant workload. |
| Separate graph publication from serving authorization | A pinned reader kept the old graph through a commit. Policy changes must be visible independently. | Evaluate policy-store consistency against a live host and directory. |
| Launch with evidence-first answers and optional generated explanation | No customer-grade LLM or agent benchmark has run. | Enable generation only on passing the evidence, privacy and cost gates. |

## 2. What happens when two tools disagree?

The fixture has two classes named Account in separate modules, each implementing validate. A re-export renames the first class, and a local parameter shadows its imported name. A union permits either receiver. The test generated and decoded a real SCIP index and sent definition, reference and edit requests over the Language Server Protocol to typescript-language-server. It used four files and eight call sites.

| Call site | SCIP definitions | LSP with four open files |
|---|---|---|
| barrel alias | auth.ts | auth.ts |
| same name | billing.ts | billing.ts |
| inherited | auth.ts | auth.ts |
| union | auth.ts, billing.ts | auth.ts |
| any | None | None |
| shadow | billing.ts | billing.ts |
| unicode | auth.ts | auth.ts |
| missing | None | None |

For five uniquely resolvable sites both tools identified the intended file in the four-open-file run. Neither returned a target for an untyped receiver or missing member. A non-ASCII character preceding a call did not disrupt this UTF-16 fixture. Changing the first call in the editor from Auth to Bill changed the LSP answer to billing.ts. The existing disk index still represented the saved state. The reference request associated the auth method with lines 3, 6, 7 and 10, including the union site.

**A failure worth preserving.** When only main.ts was opened, all eight LSP definition responses were empty in this environment. A diagnostic run showed an inferred project and an any hover. Opening all four files restored results for six sites. This observation does not establish the cause or generalize to other indexers. Use a known symbol, cross-file import and configuration check before declaring a project ready. Distinguish a server with incomplete project context from a genuinely unresolved call. Do not open every file in a large repository as the remedy.

**Resolution policy.** Start with source spans, syntax and language-specific scopes. Attach compiler-index occurrences when available. Use LSP for current overlays or high-value gaps. Compare evidence only when build profile, source identity and encoding agree. Translate UTF-8 byte offsets and UTF-16 positions explicitly. On disagreement, keep both underlying results and record why the candidate list remains open. A navigation target cannot alone establish which method ran. Track declaration, call site and runtime observation separately.

[Experiment](../../research/mark-2/semantics.cjs) · [SCIP schema](https://github.com/scip-code/scip/blob/main/scip.proto) · [SCIP TypeScript indexer](https://github.com/sourcegraph/scip-typescript) · [LSP specification](https://microsoft.github.io/language-server-protocol/specifications/lsp/3.17/specification/)

## 3. Incremental invalidation on a public codebase

I pinned [Zod revision e330964](https://github.com/colinhacks/zod/tree/e3309646b9165cffa3e0af305d9c01f6167bc2da/packages/zod/src/v4). The TypeScript compiler loaded 97 v4 sources from the public entry point with the lab compiler settings. I applied each edit separately in memory. Each run computed fresh content, module dependencies and emitted declaration hashes. A proposed selector then retained the old facts outside the selected set and substituted the new facts inside it. The comparison tested selection correctness for these records. It did not time a production incremental compiler.

| Independent edit | Declaration hash changed | Selected files | Fresh comparison |
|---|---|---:|---|
| body | No | 1/97 | 0 mismatches |
| signature | Yes | 93/97 | 0 mismatches |
| inferred literal | Yes | 94/97 | 0 mismatches |
| widened value | No | 1/97 | 0 mismatches |
| removed export | Yes | 93/97 | 0 mismatches |

One edit changed a literal exposed through an inferred type. Another changed a number already widened to the number type. Both changed runtime values, but only the inferred literal changed the emitted declaration. A stable declaration is insufficient for refreshing diagrams, behavioral summaries, data flow or external contracts. A configuration constant can change routing without changing its type.

Three edits with changed public declarations selected 93–94 files by reverse import closure even though each changed only one declaration file. Blanket importer expansion may approach a full rebuild. Measure the work of each stage independently. Use separate invalidation paths for syntax, semantic bindings, contracts, deployment interpretation, summaries and search. Switch to a full rebuild when measured cost favors it. Test re-exports, deleted paths, cyclic imports, lockfile changes, generated clients and missing files against a clean oracle before enabling incremental publication.

**Research implications.** Stack Graphs models name binding through composable graph fragments. Retain the insight that per-file fragments can be reused while bindings change. The original repository is archived. Glean's incremental model illustrates how fact dependencies and ownership cross layers. Apply this by recording which source and configuration facts justify every derived edge. If one proof disappears, retain an edge only when another valid proof survives. Fact ownership here means derivation provenance, separate from team accountability and permission grants.

[Experiment](../../research/mark-2/incremental.cjs) · [Stack Graphs design](https://github.blog/open-source/introducing-stack-graphs/) · [Archive status](https://github.com/github/stack-graphs) · [Glean incremental indexing](https://glean.software/blog/incremental/)

## 4. Search quality and the agent comparison

I indexed all 245 TypeScript files in the same v4 tree, including tests, and labeled 15 explicit questions of the form “Which core file declares this named export?” The scope was known. BM25 searched whole files. The scoped variant filtered the ranked results to core paths. A deliberately narrow expression recognized explicit exported declarations in that scope.

| Method | First result correct | Top five | Mean reciprocal rank |
|---|---:|---:|---:|
| Whole-file BM25 | 4/15 | 9/15 | 0.371 |
| BM25 filtered to core | 9/15 | 12/15 | 0.715 |
| Explicit core declarations | 15/15 | 15/15 | 1.000 |

For safeParse the target was ranked 50th globally and 13th under core. For joinValues it moved from 62nd to first with scope. These were hand-selected simple declarations. The declaration matcher is a control for this question type. It cannot establish symbol accuracy on arbitrary exports, aliases or overloaded runtime dispatch. No semantic search or agent participated in these scores.

**Routing rule.** A named definition starts with symbol identity and owner scope. A caller request uses deterministic pagination over authorized edges. A conceptual question uses lexical and semantic candidates followed by source inspection. A release claim uses a versioned inventory plus compatibility evidence. Let the model explain the returned evidence. Preserve a machine-readable route to inspect omitted pages, freshness and unresolved branches.

**Competitive test.** Give the customer's normal workflow, a connected read-only coding agent and RepOrbis the same frozen source views, catalog, environment and role. Log which resources each accessed, whether pagination finished, what was missing and which source supports each claim. Include a trap where the first few hits all look correct but the last page holds a critical consumer. Include two worlds differing only in a hidden dependency, a rolled-back deployment, and a stale API schema. Use the previously defined 30 matched sets, repeated replay and blinded evaluation. An agent has access to external tools through MCP where configured. The incremental value to measure is reliable enumeration and reproducibility. No authorized corporate MCP stack, matched users or approved model endpoint was available for a live comparison.

[Experiment](../../research/mark-2/retrieval.py) · [SQLite FTS5](https://www.sqlite.org/fts5.html) · [GitHub Copilot MCP](https://docs.github.com/en/copilot/concepts/customizations/mcp) · [Evaluation practice](https://developers.openai.com/api/docs/guides/evaluation-best-practices/)

## 5. Cross-repository traversal and release evidence

The [bridge experiment](../../research/mark-2/bridge.py) starts from an explicit fixture with one active revision per service. It does not extract the relationships from a real company. Web calls Orders through HTTP. Orders publishes an event consumed by Ledger. Reports reads Ledger data, then links back to Orders through a retry path. A staging-only link, an old revision and a same-path candidate are present.

| Challenge | Observation |
|---|---|
| Three repository boundaries | Reports was reachable at depth 3. Upstream traversal reached Web in reverse. |
| Cycle and alternate evidence | The traversal terminated. Parallel shortest-path evidence remained available. |
| Same endpoint on an unrelated service | The candidate remained visible as uncertain and never extended the confirmed path. |
| Hidden Ledger | Only Web and Orders remained reachable. The returned structure equaled the fixture where the hidden links were absent. |
| Unknown grants | Returned unavailable. No results were delivered. |
| Forced limits | A depth cut and a work cut returned distinct reasons. |
| Independent check | 100 seeded cyclic graphs × 2 directions × 4 depths matched a separate fixed-point calculation in all 800 comparisons. |

A correct search can still follow an incorrect input edge. These checks measure traversal given facts, not whether a corporate extractor found every consumer. The prototype stores shortest-path parents. Additional longer paths, effective times, region splitting, parallel deployments and detailed per-edge authorization require a richer implementation. Separate reachable-set enumeration from path enumeration. Key state by tenant, component, revision, environment, route condition and direction. Define which edge types may compose for each operation. Reading a dataset establishes dependency but cannot be presented as a synchronous call.

### Provenance must be independently verified

The release helper evaluated nine synthetic cases including an untrusted builder, failed verification, mutable tag, rebuild, conflicting commits, missing observation and desired/running drift. It consumed a simulated verifier verdict. It performed no signature verification, external attestation lookup or live cluster access. The helper assumes one artifact and repository, so conflicting commits go to review. Production must retain all legitimate materials of a multi-input build.

| Fact to establish | Minimum evidence and decision |
|---|---|
| Source produced artifact | Verify attestation authenticity, expected builder, subject digest, repository, workflow, source revision and relevant parameters against policy. Preserve failed checks. |
| Artifact deployed | Join the digest to rollout history in a specific environment. Resolve multi-platform index to the actual platform manifest with recorded evidence. |
| Workload running | Capture instance identity, observed digest, timestamp and placement. Show all simultaneously active revisions. |
| Traffic reached it | Require time-specific routing or telemetry. A configured backend can receive zero traffic. A sampled trace can establish a particular execution. |
| Contract remains compatible | Compare the actual consumer/provider versions and verification results. Retain unknowns for untested consumers. |
| Data dependency exists | Link a job run to inputs and outputs with dataset namespace and partition where applicable. Preserve missing lineage. |

[SLSA verification](https://slsa.dev/spec/v1.2/verifying-artifacts) · [Kubernetes images](https://kubernetes.io/docs/concepts/containers/images/) · [OpenTelemetry service identity](https://opentelemetry.io/docs/specs/semconv/resource/service/) · [Pact deployment matrix](https://docs.pact.io/pact_broker/can_i_deploy) · [OpenLineage](https://openlineage.io/docs/spec/facets/job-facets/)

## 6. Storage and the cost of a shared dependency

[Storage experiment](../../research/mark-2/storage.cjs) · [All 27 workload rows and methodology](../../research/mark-2/README.md#storage-comparison)

On the regular 300,000-node, 900,001-edge graph, a three-step reverse lookup returned 333 endpoints. Warm median and p95 end-to-end times were 1.206 and 1.473 ms for indexed SQLite and 21.166 and 23.976 ms for LadybugDB. These measurements include Node driver overhead and result materialization. They compare local application paths, with deliberately simple integer relationships. They exclude cold startup, concurrent enterprise access, database construction, disk growth, model calls and tenant filtering.

| Nodes | Regular two steps | Skewed two steps | Regular three steps | Skewed three steps |
|---:|---:|---:|---:|---:|
| 10,000 | 202 | 399 | 333 | 10,000 |
| 100,000 | 202 | 2,199 | 333 | 100,000 |
| 300,000 | 202 | 6,199 | 333 | 300,000 |

Each entry is the expected distinct endpoint count at exactly that walk length. On the 100,000-node skewed two-step test both engines returned 2,199 endpoints. SQLite measured 2.666 ms median versus 69.751 ms for the LadybugDB path. On the skewed graph the three-step result includes every node by construction. I stopped long uncapped attempts. The final comparison used a lab-side 5,000-endpoint cap. Five oversized cells across all query types have oracle counts only. Both engines agreed with the independent reference on all 22 timed workloads.

**Design consequences.** Maintain indexes in both directions. Separate first-page latency from exhaustive enumeration time. For interactive views, show immediate callers first, group by service or owner, expand on demand and expose scope and limits. Preserve the black and violet design direction with distinct line styles for evidence states. For impact exports, process the frontier in background pages pinned to the same snapshot. Tie resumption to a scope and policy generation. Reject stale cursors. Budget edges examined, result rows, bytes, time and memory independently. A LIMIT applied only after a large sort can still exhaust resources.

**Storage decision.** SQLite is the reference for local correctness and inexpensive reverse queries. PostgreSQL is a candidate for a shared transactional service. Verify row-level policies with a non-owner application role and check bypass privileges, background jobs and derived indexes. Keep graph-native storage as a replaceable projection where more complex queries justify it. Test six distributions before selection — a single hub, chains, cyclic packages, shared platform dependencies, overloaded tenant traffic and simultaneous snapshot changes. Compare p95, memory, total enumeration, storage, rebuild time, interruption behavior and cost. The current data cannot justify a global database winner.

[SQLite WAL](https://www.sqlite.org/wal.html) · [LadybugDB concurrency](https://docs.ladybugdb.com/concurrency/) · [PostgreSQL row security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)

## 7. Publication, authorization and recovery

The [recovery experiment](../../research/mark-2/recovery.py) used SQLite WAL and a child writer. It exited abruptly before updating the active pointer, after changing the pointer but before committing, and after committing. The first two produced generation 1 after reopening. The last produced generation 2. An earlier reader consistently saw generation 1. The receipt and active pointer agreed in each trial, and SQLite's integrity check succeeded.

**The consequence for access control is important.** Pinning the graph for reproducibility can also pin an old permission view if authorization is read through the same long-running transaction. Evaluate permission freshness outside the historical snapshot. Revalidate all source objects and the current grant generation immediately before releasing the response. In ten ordered grant cycles the simulated gate suppressed throttled, timed-out, denied and unknown decisions. It rejected the old generation after revocation and after regrant. These are controlled interleavings. A revocation arriving between the final check and transmission remains an operational boundary.

| Situation | Required product behavior | Remaining proof |
|---|---|---|
| Connector scope revoked or uncertain | Reject affected retrieval and invalidate derived answers. Retry according to provider guidance. | Real provider, directory, event backlog and rate-limit drills |
| Hidden intermediary | Strict default returns only authorized scope. An opaque signal requires explicit permission to learn that fact. | Timing, pagination, caches, exports and aggregate side channels |
| Delayed webhook or stale authorization projection | Compare source and projection freshness. Suppress protected claims until the relevant membership can be confirmed. | Revocation lag distribution, customer-approved availability tradeoff |
| Private artifact removed or restored | Replay tombstones and grants before readers reconnect. Maintain a derived-data inventory. | Restore, retention hold and deletion receipts across every store |
| User asks for historical state | Apply current permission to historical facts and rebuild authorized output. | Two identities and two effective policy versions on the same input |

Zanzibar illustrates consistency between content and authorization. OpenFGA documents a mode that skips cached results. Querying an authorization database directly cannot compensate for a host revocation that has yet to reach that database. Track the source observation and the policy generation separately. Require RO-103–117 on all enabled paths before any private connection. The lab clears none of those gates for customer use.

[Zanzibar research](https://research.google/pubs/zanzibar-googles-consistent-global-authorization-system/) · [OpenFGA consistency](https://openfga.dev/docs/interacting/consistency) · [GitHub rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)

## 8. What MARK_3 can specify now

Use a modular application and isolated workers. An immutable fact generation joins the repository-specific and environment-specific inputs. Keep a separate policy decision at serving time. The first integrated slice should support one service owner, one change proposal and one environment.

| Boundary | Required inputs and outputs | First failure to test |
|---|---|---|
| Inventory and connector | Native instance ID, repository ID, pinned revision, manifest, permission scope and availability | Rename, duplicate ID on another host or incomplete pagination |
| Semantic ingestion | File digest, parser version, configuration and occurrence spans to typed declarations and candidate bindings | Same name in two modules, degraded LSP, inferred public type |
| Bridge resolution | Versioned interface plus consumer, provider, config evidence and deployment observation to scoped links | Same endpoint on two providers and version skew |
| Publication | Verified fact partitions, tool versions, expected generation and durable receipt to active pointer | Writer exit, newer run wins, stale generation rejected |
| Query | Intent, authorized graph view, budgets and cursor to paths, coverage, candidates and reasons | Hidden intermediary, high-degree hub or expired grant |
| Answer and review | Source-backed claims, limitations and named responsibility to a read-only review packet | Missing critical consumer or unsupported approval |

### Acceptance sequence

1. **Reproduce the benchmark fixture in our own code.** Parse a web client and an API from source. Require evidence for each call site and a negative control sharing the endpoint. Keep the two candidate providers distinct.
2. **Add the second and third bridges.** Extract an actual message subscription and a dataset consumer. Compare with the synthetic expected graph. Expose stale and missing lineage instead of filling gaps.
3. **Validate generation and disclosure.** Rebuild after a rename, branch switch, lockfile edit, rollback and permission change. Compare the full evidence graph with a clean rebuild. Complete the private-data gate on synthetic accounts.
4. **Select a pilot through the readiness audit.** Verify an artifact chain, explicit contract and accountability source. Use the [measurable thresholds](../../validation/mark-2/MARK_2-pilot-protocol.md#3-measurable-acceptance-tests) on held-out data. Extend to an independent second organization only with adequate evidence.
5. **Authorize investment by results.** Measure whether the owner saves 30% of the time on correct decisions. Compare a connected agent under the same permissions and with equal access to evidence. Do not claim a productivity advantage from the lexical test.

### Research still requiring external conditions

- A connected agent comparison requires an approved model, matching connectors, a usage budget and controlled identities. Public references describe tool access, not comparative outcomes.
- Production-scale results require a representative code corpus and event workload, concurrent users, the selected host and actual deployment constraints. The 300,000-node synthetic graph does not test large-repository parsing throughput.
- Live deployment proof requires trusted attestations, a runtime inventory and an approved environment. The lab used simulated evidence. Authenticated Git hosts and private data were outside the experiment.
- Additional runtime checks include a link-capable Linux runner for the earlier GitNexus failures, full semantic retrieval with measured recall, a comparison of shared-service storage, realistic per-tenant isolation and a second language.

**Readiness judgment.** MARK_3 can begin with reversible architecture decisions and explicit tests. The work establishes a research baseline for the team. Customer deployment, comparative product claims and final infrastructure commitments remain conditional on the missing measurements.
