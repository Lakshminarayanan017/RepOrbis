# MARK_3 | Data, analysis and query contracts

[System architecture](architecture.md) · [SQL](reference.sql) · [OpenAPI](openapi.yaml) · [Example](../../validation/mark-3/example.json)

## Identity and storage

A tenant owns workspaces. A repository is identified by host instance and immutable native ID within its tenant. A workspace generation selects one or more snapshots per repository. The snapshot commits to repository, commit, relevant config, build target and dependency identity. A historical query pins the entire vector. A name, branch, tag or user email may be a lookup hint. Stable identity requires the authoritative record.

```mermaid
erDiagram
    GENERATION ||--o{ MEMBER : pins
    MEMBER ||--o{ ENTITY : defines
    MEMBER ||--o{ EVIDENCE : locates
    ENTITY ||--o{ CLAIM : originates
    ENTITY o|--o{ CLAIM : receives
    EVIDENCE ||--o{ CLAIM : anchors
    CLAIM ||--o{ SUPPORTING_EVIDENCE : requires
    EVIDENCE ||--o{ SUPPORTING_EVIDENCE : supplies
    GENERATION ||--o| PUBLICATION : commits
```

The SQL schema covers the local graph slice. Composite foreign keys include tenant, workspace and generation. An accidental join across revisions fails at insertion. Application authorization remains mandatory for reading rows. Writer code must enforce append-only publication, since SQLite constraints alone cannot prevent a privileged writer from mutating history. Use distinct read-only handles for queries. Public generation handles are random, access-scoped mappings to internal revisions. Never expose internal counters that could reveal hidden changes. Keep the same visible handle for an unchanged authorized view and store the internal origin separately.

| Record | Identity or constraint | Why it matters |
|---|---|---|
| Member | Snapshot ID, repository, commit and build profile | Multiple live releases or profiles can coexist. Validate that the profile digest includes all material configuration. |
| Entity | Within a snapshot, derive a key from language, repository-relative path, qualified owner, declaration kind and discriminator | Two identical display names stay distinct. Link moves explicitly with time and evidence. |
| Evidence | Immutable object reference, content digest, inclusive one-based lines and producer | Reopen the exact revision. The extractor retains byte offsets and native encoding in its source map for highlighting. |
| Claim | One source, relation, optional target, resolution, basis, environment, primary and supporting evidence | Each record represents one sufficient proof. All records in that proof must be permitted and valid. Alternative proofs can survive independently. |
| Publication | Manifest digest, time, revision and active pointer | A receipt proves a generation was committed. It cannot certify source correctness. |

In the first slice the evidence object is a Git file. Before runtime ingestion extend it with object kind, trusted authority, native record ID, effective interval, observation time, environment, deployment UID and content digest. Add a typed API variant for these records before accepting non-source citations. Runtime evidence must never be forced into invented file paths or commit IDs. The first adapter emits unknown exposure until that extension passes verification.

### Analysis graph

| Phase | Dependencies | Output and update behavior |
|---|---|---|
| Inventory | Approved workspace and host state | Snapshot manifest, path status, ignore decisions and coverage denominator |
| Syntax | Inventory and content | ParsedFile per content digest, grammar version, preprocessing settings and language. Attach paths independently. |
| Declarations | Syntax | Registry of scopes, symbols, visibility, exports and signatures. Publish only after all participating partitions finish or fail explicitly. |
| Binding | Declarations, imports and build configuration | Resolve aliases, shadowing, re-exports, receiver types, overloads, inheritance and injection. Retain reasons and candidate sets. |
| Surface extraction | Syntax and binding | Routes, fields, generated clients, event schemas, SQL, tests, build references and framework markers, each with coverage by adapter |
| Local graph | Binding and surface facts | Typed edges and reverse indexes. Unresolved references remain searchable. Recursion stays in the graph. |
| Workspace resolution | Frozen local graph vector, contract versions, routing configuration | Compatible contract, configured routing and observed runtime claims remain individually addressable. |
| Derived views | Local and workspace claims | Text and symbol projections, test associations, optional communities and process summaries. Rebuild by dependency. |
| Publication | Required phases and evidence checks | Manifest with generations, coverage and checksums. Optional failed projections report degradation. |

The phase dependency graph is acyclic. The analyzed software may contain cycles. Schedule stages in topological order. Parse independent files concurrently under resource ceilings. Run fixed-point type propagation within a stage on strongly connected components. Bound iterations and preserve unresolved members on nonconvergence. Give every attempt an input digest, output schema version, lease, generation and attempt number. Ignore callbacks from expired leases. A duplicate completion with a different digest triggers quarantine and review.

### Binding and bridge rules

1. Collect declarations before cross-file binding. Resolve names from lexical scope outward under provider rules. Narrow method targets using receiver and signature constraints. Record the original span for every reference. A receiver typed as a union keeps all applicable targets.
2. Match SCIP occurrences only to the indexed commit, build configuration and range encoding. Verify LSP readiness against a known definition and imported symbol. A changed editor buffer has a separate overlay identity. Keep discrepancies and avoid silently adopting a single navigation result.
3. For packages, require registry, resolved package identity, version and export mapping. For HTTP, persist method, normalized path, operation, schema version and authority independently. A matching path can propose candidates. A client bound to a versioned contract can prove use of an interface. A service endpoint requires additional routing proof.
4. In the sample, the synthetic profile maps @shop/payments-v1 to the pinned payments contract. The typed checkout uses the declared Payment field. The legacy function uses any, so its field access stays ambiguous. An imported real package requires lockfile and package provenance. No destination or running version follows solely from these source lines.
5. Events require cluster, namespace, topic, subject, version and subscription condition. Dataset edges require environment, dataset namespace, partition, job and run identity. A retry edge may create a cycle. An event replay can involve older versions. Never describe an asynchronous dependency as an immediate function call.
6. Verify the build attestation against policy, expected builder and artifact digest. Join it to deployment and observation evidence in the same time window. Preserve canary and region alternatives. Changing one digest invalidates exposure claims without forcing the language parser to rerun. [SLSA verification](https://slsa.dev/spec/v1.2/verifying-artifacts)

## Incremental publication

Track derivation dependencies separately from code relationships. A row may be derived from several sources that never call one another. Examples include a path alias, generated SDK, schema file and gateway rule. Index the reverse dependencies of both successful and failed lookups so that newly added definitions can resolve earlier gaps.

- **Body change** — Refresh affected call sites, raw chunks, summaries and inferred external behavior. Compare the effective public surface after inference.
- **Public surface change** — Revisit importers, generated consumers and incompatible contracts. Include old and new dependency graphs for deletes and moves. Compare cost with a full rebuild.
- **Configuration change** — Rebind affected build profiles even when source blobs match. Refresh environment-specific bridges independently.
- **Permission change** — Invalidate derived serving grants, cached answers and cursors immediately. Recompute authorized views before serving. Do not wait for indexing.

Stage all output under a fresh revision. Verify digests, evidence ranges, required claim semantics, profile and analyzer versions, and current reconciliation intent. A critical failure marks the attempt failed. Publish a permitted partial generation only with recorded gaps and explicit incomplete coverage. A required projection that cannot enforce access blocks publication.

The publisher takes a short write transaction. Verify the revision is validated and the expected previous generation is still active. Insert the receipt, conditionally update the pointer with the expected revision, require exactly one affected row, mark published and commit. For a new workspace use a single insert guarded by the primary key. Roll back on any conflict. A retry checks an existing receipt and digest before repeating work. A late writer cannot publish an obsolete manifest even if its assigned number is larger. Restore older content by publishing a newly validated revision.

## Query execution

**Direction.** Store claims in semantic direction from consumer to dependency. For upstream impact start at the dependency and read inbound edges, then reverse the witness path for display. A change to Payment.amount_cents can have the witness checkout → pay → amount_cents. The traversal budget counts repository boundaries independently from local symbol hops.

| Intent | Allowed evidence | Result |
|---|---|---|
| Exact caller | Resolved CALLS within pinned scope | Distinct caller with one or more occurrence ranges |
| Contract impact | READS_FIELD, USES_OPERATION, IMPLEMENTED_BY and upstream CALLS | Potentially affected consumers with field-level basis. Require a versioned endpoint join for the implementation. |
| Runtime route | ROUTED_TO and corresponding deployment records | Configured, running or traffic observed with explicit environment and observation time |
| Indirect exposure | CONSUMES_FROM and READS_DATA_FROM in a supported impact policy | Delayed or asynchronous dependencies, separately labeled |
| Concept search | Keywords, exact symbols, optional vectors and summaries | Ranked discovery results. Reopen raw source before implementation claims. |

### Bounded traversal

Authorize the initial target. Load a policy-filtered inbound adjacency batch for the generation and environment. Keep a queue keyed by entity occurrence, revision, build profile, environment, route condition and direction. Track nondominated costs in local hops and crossings. A shorter path that crosses more boundaries must not discard a longer path with crossings left. Retain alternative permitted proof IDs for equal-cost paths. Distinguish reachable entities from enumerating all paths.

Before expansion, verify entitlement to the edge, both endpoints and every item in the proof. Inspect restricted scope inside the authorization boundary. Never derive public work counts, warnings or pagination from inaccessible claims. Stop candidate expansion and retain permitted ambiguous sites for review. A hidden path cannot supply a shortcut between two visible nodes. A separately proven visible route remains usable.

Initial tunable lab limits are 25 findings per page, 100 maximum, three requested repository crossings by default in the UI, eight maximum, 32 local hops, 10,000 examined permitted edges, 2 seconds of graph work and 2 MiB per response. These are design parameters to measure. Charge work during expansion, including cycle handling. Once a depth or work limit excludes reachable results, return partial with the relevant reason. At a natural leaf the reached depth may be smaller than requested with complete coverage.

For pagination store the frontier, visited costs, retained proofs and accumulated limitations server-side for up to five minutes. Bind the opaque handle to tenant, principal, visible generation, request digest, profile and authorization generation. Recheck access on replay. Reject changed inputs or expired cursors without revealing private objects. Preserve prior gap reasons through the final page. If the frontier is lost, require a restart. A hard budget cut without a page cursor remains incomplete. Offer a narrower scope or an explicit background investigation in a later release.

### Wire behavior

Use the [four API operations](openapi.yaml) in sequence. Ask for the visible generation, locate a symbol, submit the impact request, and retrieve each permitted evidence object by ID. Resolve workspace membership server-side. The caller cannot submit a tenant or permission list. A consumer path is ordered, contiguous and ends at the requested target. Exposure stronger than unknown needs independent evidence. Only materialize excerpt content on a fresh, permitted evidence request.

| HTTP status | Code | Handling |
|---|---|---|
| 400 | invalid_request | Correct unsupported limits or malformed handles |
| 401 | unauthenticated | Reauthenticate |
| 404 | unavailable | Use the same response for absent and inaccessible resources |
| 409 | restart_required | Discard cursor, reload authorized generation and start again |
| 429 | rate_limited | Respect retry guidance for RepOrbis request quotas |
| 503 | temporarily_unavailable | Retry when the identity or evidence authority is available. Never return cached private results on uncertainty. |

### Retrieval and generated answers

Generate candidates inside authorized partitions. Prefer exact identities for structural questions. For concepts, combine lexical and semantic rank lists using a single versioned reciprocal-rank formula with one-based ranks, k = 60 as an initial setting, and a stable identity tie-break. Preserve rank contributions, exclude stale summaries and reopen each material claim's source. Use full source for central spans, signatures and relevant call lines for neighbors, and compact summaries for distant branches. Stop at the token budget and expose undisplayed results separately.

The model receives only approved excerpts, claim IDs and coverage. It cannot call a mutation endpoint. Reject invented evidence IDs, inaccessible citations and stronger exposure statements than the deterministic record permits. If an assertion cannot be verified, remove it or return the evidence view. Hold generated prose until the final authorization check. Delete cached explanations with their dependent sources. Benchmark the generated path under the [pilot protocol](../../validation/mark-2/MARK_2-pilot-protocol.md) before enabling it.
