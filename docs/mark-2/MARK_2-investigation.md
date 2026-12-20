# MARK_2 | GitNexus engineering investigation for RepOrbis

19 December 2026 • Research record • RepOrbis • Companion to MARK_1

**Decision.** Proceed to architecture design with a versioned evidence model and one cross-service pilot. Use GitNexus as a behavioral reference. The first milestone should distinguish a matching contract, a configured destination and a request observed in production. Combining those three claims into a single confidence value could send the wrong team a change request.

**Investigation boundary.** I checked out GitNexus 1.6.12 at [1f8f5570c87ac680d7a39a6b7a24d135a55361da](https://github.com/abhigyanpatwari/GitNexus/commit/1f8f5570c87ac680d7a39a6b7a24d135a55361da). This revision covers 12,765 tracked files, including 1,696 files ending in .test.ts under gitnexus/test. This is a targeted source audit of the principal execution paths, a selected test run and small experiments. The counts describe the inventory. They do not imply file-by-file review or coverage of every framework. All GitNexus source links below point to that revision. The [lab record](../../validation/mark-2/MARK_2-lab.md) includes the dependency map, fixture, reproduction instructions and test ledger.

## 1. Decisions that change MARK_1

| Prior assumption or open question | Evidence | Implication for RepOrbis |
|---|---|---|
| Default pipeline described as 19 phases | 24 registrations, 22 enabled with empty options, 2 additional program-dependence graph (PDG) stages | Store a per-run phase manifest. Compare outputs, never assume parity from a phase count. |
| A stage called crossFile propagates types | At this revision it disposes of a temporary accumulator. Scope resolution handles imported return types and receiver-bound calls. | Name phases after their outputs and make resource lifetime explicit. |
| A DAG will give parallel execution | The runner awaits each phase in sorted order. Parsing has its own workers. | Start with deterministic stage execution and bounded file parallelism. Test for hidden shared graph writes before scheduling simultaneous stages. |
| Multi-repo search alone differentiates the product | Groups already support search, contract sync, impact and trace. | Differentiate with deployment-aware disambiguation, multiple typed crossings, project ownership and evidence that survives historical queries. |
| An exact contract confirms a dependency | The same synthetic client matched two independent providers, both scored 1.0. | Return a candidate set until additional evidence selects a destination. |
| One retrieval implementation represents all endpoints | The standalone hybrid helper and the MCP query path use different rank offsets. | Evaluate the actual public endpoint. Version ranking logic and record explanations. |
| Broad language coverage implies equal precision | 19 provider and 19 scope resolver registrations. Semantic behavior depends on each provider and framework. | Publish a capability matrix by language, framework and operation. Gate each cell with tests. |

The GitNexus root license and package metadata identify PolyForm Noncommercial 1.0.0. The proposed commercial design uses independently authored components. Review licensing before any source reuse, bundling or commercial dependency decision. [License](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/LICENSE) · [Package](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/package.json)

## 2. Source-to-answer walkthrough

### 2.1 Start a run and establish the workspace

The CLI prepares storage, resources, worker settings and analysis options, then delegates to the shared analysis orchestrator. The orchestrator calls the ingestion pipeline and separately manages persistence and publication. A completed parser callback cannot establish that users can query the resulting database. [CLI](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/cli/analyze.ts#L1874) · [Pipeline invocation](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/run-analyze.ts#L3683) · [Publication](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/run-analyze.ts#L1371)

**Design** — Assign an analysis ID, immutable repository identity, commit, source manifest, build profile and analyzer versions before work starts. Track scanned, parsed, resolved, persisted, validated and published states separately. Keep an old permitted view available during a failed refresh and show its age. In a dirty checkout, include a private content overlay in the identity.

### 2.2 Scan, structure and parse

Scan walks repository paths, applies exclusions and captures language-specific resolution inputs. Structure creates graph nodes for paths. Parsing uses worker infrastructure, chunking, a parse cache and a ParsedFile store. The preconditions on the parse phase include structure, Markdown and COBOL handling. Distinguish an unsupported file, a failed parse and a successful parse that yields zero declarations. [Scan](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/scan.ts#L126) · [Structure](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/structure-processor.ts#L6) · [Workers](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/parse-impl.ts#L809) · [Temporary artifacts](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/parse-impl.ts#L1031)

**Design** — Cache pure syntax by source digest, grammar, extractor and preprocessing version. Bind occurrences to repository, path, language, build target and snapshot separately. Reuse must respect tenant and data handling boundaries. Save ranges for declaration, identifier and individual call site. A file skipped by size, parser failure or policy changes the permitted completeness of the answer.

### 2.3 Schedule phases and control shared state

The registry applies predicates to phase registrations. The runner checks duplicate names, missing dependencies and cycles, orders phases using Kahn’s algorithm, accepts seeded outputs and passes a map of declared dependencies. Its execution loop awaits each phase. Shared graph mutation remains a relevant ordering constraint even where two declared dependency lists appear independent. [Registry](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline.ts#L367) · [Runner](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/runner.ts#L165) · [Cleanup](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/cross-file.ts#L82)

**Design** — Require typed inputs, output version, content and context keys, declared read/write sets, retry behavior and a diagnostic summary for each phase. Publish append-only fact batches or deterministically merged partitions. Exercise cancellation, worker loss, duplicate delivery and outdated cached output. Never transfer a mutable global graph between tenants.

### 2.4 Resolve definitions and calls

The resolver phase depends on parse, crossFile and structure. The language registry supplies rules. The main pipeline narrows overloads, propagates imported return types, evaluates receiver-bound calls, considers free-call fallbacks and replays receiver-bound calls as information improves. The outcome model distinguishes resolved, suppressed, guessed, refused and re-export ambiguity cases. Inspecting output types alone cannot establish which diagnostic details survive persistence and retrieval. [Provider map](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/languages/index.ts#L40) · [Resolvers](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/scope-resolution/pipeline/registry.ts#L44) · [Orchestration](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/scope-resolution/pipeline/run.ts#L1713) · [Outcomes](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/scope-resolution/resolution-outcome.ts#L60)

For a call such as service.validate_user(user), recover the local binding of service, its constructor or inferred type, any import alias, the owning module and applicable inheritance and overload rules. A billing method with the same name must remain an independent entity. Preserve multiple candidates for unresolved dispatch. If a compiler index is available, record which build configuration produced the answer. Conflicting facts deserve a diagnostic and review.

**Design** — Keep repository-aware symbol identity separate from each occurrence. Group identical caller/callee pairs for visualization while preserving each underlying range. Record explicit candidate, ambiguous, unresolved, external and partial states alongside verified facts. A confirmed static edge, a guessed call and a measured invocation have different meanings. Retrieve them independently.

### 2.5 Derive larger structures

Framework phases add routes, tools, ORM facts, Spring relationships and Symfony configuration. Method resolution order and dependency injection enrich program structure. Leiden clustering groups symbols. Process extraction ranks likely entry points and traces bounded paths. The code records limits affecting paths and entry points. Communities can suggest subsystem boundaries and processes can aid navigation. Team accountability and runtime execution require their own evidence. [Communities](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/community-processor.ts#L29) · [Entry points](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/entry-point-scoring.ts#L101) · [Trace budgets](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/process-processor.ts#L79)

**Design** — Label generated clusters, retain the derivation version and show truncation. Keep manually managed service boundaries independently addressable. Give each project its own mapping from components to owners, reviewers, operational teams and milestones. Preserve past assignments.

### 2.6 Persist, refresh and publish

The observed path writes graph data into LadybugDB. Incremental code tracks importer expansion, effective write sets, escalation, verification and identity reconciliation. The sampled escalation predicate requires at least 50 deletions in its delete-count input and an effective write count strictly greater than half the current files. This helper governs one write-plan decision. A full write can still reuse parse artifacts. Deleted paths can make the ratio exceed one. [Write set](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/run-analyze.ts#L4367) · [Escalation](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/incremental/escalation-gate.ts#L23) · [Write and reconciliation](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/run-analyze.ts#L5019) · [Publication implementation](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/analysis-publication.ts)

**Design** — Start with a reproducible full build as the oracle. For each changed source, compare exported semantic facts as well as body text. Invalidate dependents on compiler configuration, package resolution, generated contracts, service routing and dependency changes. Stage a new generation, verify counts and referential integrity, then publish a manifest with a generation check. Test that interrupted writes leave either the complete prior view or complete new view. Choose thresholds from measured fanout, write cost and disk pressure.

### 2.7 Search, context, impact and answers

The local backend exposes query, context, change detection, trace and impact. Query combines lexical and vector results using reciprocal rank fusion, checks identity, groups hits into processes and includes a cohesion contribution. In the observed loop the zero-based index i contributes 1/(60+i). The standalone helper contributes 1/(60+i+1). Multi-repository merging uses 1/(61+index) with deterministic tie-breaking. These differences are small but relevant for regression fixtures. [Public query](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/mcp/local/local-backend.ts#L4089) · [Aggregation](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/mcp/local/local-backend.ts#L4456) · [Hybrid helper](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/search/hybrid-search.ts#L49) · [Multi-repo merging](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/mcp/local/multi-repo-query.ts#L89)

| User question | Recommended first operation | Answer requirement |
|---|---|---|
| Where is retry backoff implemented? | Lexical and semantic retrieval plus source read | Current source excerpts and alternative matches |
| Who calls this method? | Resolve symbol, then enumerate reverse edges | All pages, branch, scope and coverage limits |
| How does checkout reach billing? | Directed local trace plus verified bridges | Evidence on every hop and gaps visible |
| What breaks if we remove a field? | Schema diff, consumer use, deployment and reverse dependencies | Separate possible, incompatible and deployed exposure |
| Is the project delivered? | Required work, build, rollout and verification facts | Deployment evidence per required region and cohort |

Use an LLM to explain selected, authorized evidence. Store an evidence ID for each material claim. A top-k search cannot certify complete caller enumeration. When the model is unavailable, return structured evidence, coverage and source links. Label summaries and prevent superseded summaries from entering an answer.

### 2.8 Synchronize repository groups and trace across them

Group sync stages each repository’s extracted contracts. The source includes HTTP, GraphQL, gRPC, Thrift, topic, include and workspace/manifest discovery. It builds a provider index, performs exact matching and optionally wildcard matching, then records suppressed matching stages. Unreadable or missing members and unknown provenance can mark results as lower bounds. [Extraction](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/group/sync.ts#L367) · [Workspace discovery](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/group/sync.ts#L568) · [Match stages](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/group/sync.ts#L685) · [Completeness](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/group/completeness.ts#L133)

The exact matcher normalizes HTTP method case and trailing slashes, respects a manifest provider constraint and normally excludes same-repo matches unless service labels distinguish the two sides. It emits every eligible matching provider in our collision fixture. A repository group can therefore hold multiple exact links for the same consumer. [Normalization](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/group/matching.ts#L60) · [Provider restriction](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/group/matching.ts#L189) · [Emission](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/group/matching.ts#L227)

Group trace joins local paths over a single ContractLink using symbol identity. Impact clamps cross depth to one, with a neighbor fanout guard of 50. Trace has a separate 50-crossing trial cap. The number of extractors is distinct from the number of supported end-to-end trace types. [Trace](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/group/cross-trace.ts#L5) · [Trace limit](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/group/cross-trace.ts#L325) · [Impact](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/group/cross-impact.ts#L52)

**Design** — Traverse over (repository, revision, symbol, environment, contract version, direction) with cycle detection, explicit depth, node and wall-time budgets. Check permission before expansion. Store parent evidence and conditions along each branch. Merge convergent paths without losing the distinct reasons they exist. Return a resumable frontier, visible limits and lower-bound status for truncated searches. Do not expose hidden members or their counts. Never chain low-quality links into a verified route.

### 2.9 UI and operating boundaries

The web client references Sigma and ForceAtlas2 with worker-based layout and overlap management. RepOrbis should benchmark the approach on dense neighborhoods, giant hubs and progressive expansion. Use the saved black and violet theme. Give confirmed, candidate and observed edges distinguishable line patterns and labels. Show path provenance, selected revisions and unresolved gaps beside the graph. A keyboard-accessible table should support the same inspection. [Renderer](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus-web/src/hooks/useSigma.ts#L2)

The source includes server origin handling, MCP policies and repository selection. This review does not establish enterprise tenant isolation. RepOrbis needs separate tests for effective host grants, revocation during a query, cache invalidation, deletion and restore, policy drift and disallowed model routes. Treat repository contents as data. Restrict model-generated actions to explicit, independently authorized operations. [Server boundary](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/server/middleware.ts) · [MCP repository policy](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/mcp/repository-policy.ts)

## 3. What the experiment established

Two locally committed TypeScript repositories represent a frontend and an Express backend. Both indexed successfully with full-text search disabled. Group synchronization discovered a consumer and a provider, wrote one HTTP contract link, recorded both commit IDs and reported no missing members. No hand-authored link was needed. The CLI returned the following directed path.

| Hop | Evidence | Reported score |
|---|---|---:|
| shop-web/checkout.ts line 2 to shop-web/api.ts line 1 | checkout calls pay | 0.85 |
| shop-web/api.ts line 1 to shop-api/server.ts line 4 | pay matches createPayment through POST /payments | 1.00 |
| shop-api/server.ts line 4 to shop-api/billing.ts line 1 | createPayment calls charge | 0.85 |

Reverse impact on charge found createPayment locally and checkout across the bridge. The CLI labeled local risk LOW and group risk HIGH. These labels were tool outputs on four synthetic files. Calibrate risk independently against actual changes and incidents before relying on it for release decisions.

**Three distinctions affect the product interface.**

1. A requested cross depth of three was reduced to one. The impact response returned a depth warning alongside truncated=false. Show requested depth, executed depth and reasons for gaps prominently. A successful response is insufficient evidence that the original scope was covered.
2. The source integrity diagnostic reported one unverified edge per repo, with zero checked sites and a collapsed identity reason. The group trace still succeeded. Preserve separate fields for edge existence, source-range verification and answer completeness.
3. The client uses a relative URL. The group link is a plausible static contract relationship. The fixture has no reverse proxy or deployment configuration. Adding a second matching provider to the isolated matcher generated two exact links. For RepOrbis, a release decision must include routing and applicable revisions, or mark the target as ambiguous.

The final selected upstream runs covered **490 cases across 20 files**. Of these, 446 passed, 24 failed with Windows link permission errors and 20 were skipped. Separately, 18 direct behavior probes matched expectations. The CLI experiment ran successfully despite Windows skips in the upstream test suite. No full upstream test run, production-scale benchmark, runtime trace or live corporate pilot was performed.

## 4. Technology choices to validate

| Candidate | Role | Decision experiment |
|---|---|---|
| Tree-sitter plus provider-specific passes | Fast syntax and source locations | Compare malformed files, aliases, embedded languages and worker memory against compiler-backed indexing |
| SCIP indexers | Offline definitions, references and occurrence identity | Measure additional correct edges, required build setup, indexing cost and stale-index rejection |
| Language server | Targeted semantic resolution | Compare cold and warm latency for ambiguous high-value calls and ensure environment-specific caching |
| Stack Graphs concepts | Per-file composable name binding | Study the resolution model on import cycles and re-exports. Review maintenance before adding a dependency. |
| Glean concepts | Immutable layered facts and dependent recomputation | Compare affected fanout and incremental equivalence under build changes |
| Relational fact tables versus graph-native queries | Graph persistence and versioned traversal | Use the same fixture for reverse callers, mixed-version bridges, high-degree neighbors, concurrent readers and cancellation |
| Search engine plus optional vector index | Exact and conceptual retrieval | Compare source-only, lexical, semantic, structural and combined results using identical authorization and revisions |
| Sigma-style WebGL rendering | Large interactive neighborhoods | Benchmark graph interaction latency and readable labels with 1k, 10k and 50k visible elements. Scale by progressive expansion. |

Primary references for the technologies and design ideas above follow. These are research candidates, without comparative performance results yet. [Tree-sitter](https://tree-sitter.github.io/tree-sitter/) · [SCIP](https://github.com/sourcegraph/scip/blob/main/docs/DESIGN.md) · [LSP](https://microsoft.github.io/language-server-protocol/) · [Stack Graphs](https://github.com/github/stack-graphs) · [Glean](https://engineering.fb.com/2024/12/19/developer-tools/glean-open-source-code-indexing/)

## 5. Proposed contracts for MARK_3

| Object | Required fields | Invariant |
|---|---|---|
| Snapshot | tenant, host instance, native repo ID, commit, tree, configuration, build profile, analyzer versions | Readers can identify exactly what was analyzed |
| Occurrence | snapshot, file, language, symbol ID, range, role, source digest | Distinct references between the same pair remain inspectable |
| Binding | occurrence, candidates, resolver, status, evidence, refusal reason | Uncertainty survives every layer |
| Contract | ecosystem, transport, operation, version, namespace, service, producer or consumer, evidence | Normalize according to transport semantics and retain the raw value |
| Bridge | both snapshots, endpoint symbols, contract, environment, routing conditions, time, evidence kind | Interface compatibility, configured routes and runtime observations remain separately queryable |
| Coverage | requested and executed scope, source availability, failed phases, skipped matchers, budgets, freshness | Empty results require an explanation of coverage |
| Response | authorized paths, citations, uncertainty, claim IDs, supported action, expiration | A user can verify every significant claim against accessible evidence |

Use a modular application with isolated analysis workers for the first prototype. Keep parser, storage, retrieval and language tooling behind narrow contracts. Add an organization layer that maps services to owners, projects, supported versions and deployments. Native project systems remain authoritative for ticket status. Deployment records govern rollout claims. An LLM cannot grant permission, override policy or promote a candidate edge.

## 6. Decision gates for further work

| Order | Build or measure | Exit evidence | Existing scenario IDs |
|---|---|---|---|
| A | Baseline and authorization | Approved pilot, representative questions, visible inventory and reliable revocation on every query surface | RO-001–014, RO-103–117 |
| B | Reproducible repository indexing | Known definitions and calls, overload ambiguity, source ranges, failed-file coverage and deterministic snapshots | RO-015–046 |
| C | Cross-repository bridge | Frontend to service to event consumer across three repositories, duplicate providers, conflicting deployments and a missing member | RO-047–064 |
| D | Incremental equivalence | Change a method body, exported type, lockfile, gateway and environment. Compare every resulting fact with a clean rebuild. Kill a writer and recover the last valid view. | RO-015–030, RO-065–077 |
| E | Retrieval and release intelligence | Reproduce historical deploys, contested ownership and rollback. Measure critical consumer misses, false certainty, evidence precision, answer time and cost against existing tools. | RO-078–089, RO-118–130 |
| F | Governed changes | Dry run, scoped approval, execution receipt, idempotent retry and recovery on partial failure | RO-090–102 |

[Scenario register](../../validation/RepOrbis-scenarios.csv) · [Enterprise plan](../overview/RepOrbis-enterprise-plan.md)

**Recommended first engineering decision.** Use TypeScript for the first controlled cross-repo benchmark because we now have a working reference example. Let the actual pilot decide the first supported customer language. Start MARK_3 with the snapshot and evidence contracts above. Defer final database, hosting and model commitments until the workload comparison is complete.
