# MARK_3 | RepOrbis system architecture

20 December 2026 · Design baseline 0.1 · Proposed for implementation planning

**The first user is a service owner reviewing a breaking change.** They select the field Payment.amount_cents in an exact repository revision and ask which consumers need to migrate before it can be removed in production. RepOrbis must show the relevant code, who is responsible where known, whether each consumer is deployed, and what remains uncertain. The owner makes the release decision.

A useful first release must work when the best answer is “Checkout reads this field. Deployment is unverified. One visible reference still needs review.” The [worked example](../../validation/mark-3/example.json) demonstrates that case using synthetic inputs. “Complete” always means complete for the authorized, indexed scope and selected traversal policy. It never grants release approval.

## Architecture map

```mermaid
flowchart TD
  S["Git, catalogs, CI and deployments"] --> A["Read-only connectors"]
  A --> B["Snapshot and job registry"]
  B --> C["Isolated analysis workers"]
  C --> D["Repository facts"]
  D --> E["Workspace resolution"]
  E --> F["Validated generation"]
  F --> G["Authorized retrieval"]
  I["Identity and policy"] --> A
  I --> G
  G --> H["Evidence and impact API"]
  H --> U["RepOrbis web client"]
```

Start with one modular application and independently supervised worker processes. The application owns policy, job scheduling, publication and queries. Workers receive bounded source inputs and return fact batches. Keep the code-host credential in the connector process. Repositories, documentation, uploaded schemas and tool outputs are untrusted data. Ordinary indexing reads files without running installations, builds or repository scripts.

| Boundary | Owns | Stable contract |
|---|---|---|
| Workspace | Tenant identity, installations, teams, profiles and workspace membership | Resolve a host-native repository ID to a permitted snapshot |
| Ingestion | Reconciliation, file manifests, checksums, parse coverage, checkpoints | Snapshot manifest plus diagnostics for every path |
| Analysis | Language providers, declarations, bindings, framework extraction | Source-located facts with derivation and uncertainty |
| Workspace resolution | Contract consumer/provider matches, package mapping, deployments and lineage | Versioned cross-repository claims with supporting proof |
| Publication | Integrity checks, immutable revisions, receipts and retention | Compare-and-swap active generation |
| Authorization | Effective grants, freshness, current policy and disclosure rules | Allow, deny or unknown by principal, operation and evidence object |
| Investigation | Search, graph expansion, impact, pagination and answer verification | Authorized findings, ordered evidence paths and scope limits |
| Management | Ownership roles, work links, reviews, exceptions and campaigns | Read models first. Scoped action ledger in a later stage |

A failed parser affects file coverage. A failed graph validation prevents publication. A failed model leaves the evidence view usable. A failed authorization check suppresses affected evidence and any inference derived from it.

## Technology decisions

These are reversible choices for a local reference implementation. MARK_2 tested individual behaviors. The assembled stack still requires integration tests.

| Layer | Starting choice | Reason and reconsideration point |
|---|---|---|
| Application | TypeScript on Node 24, Fastify HTTP adapter, OpenAPI 3.1 | Share identifiers and schemas with the web client. Test serialization and runtime validation against the contract before committing to the adapter. |
| Interface | React, TypeScript, Vite, CSS variables, Sigma and Graphology behind a rendering adapter | A narrow graph view can share selection with the findings table. Keep the table usable without WebGL. Benchmark the largest readable neighborhood. |
| Analysis | Tree-sitter providers for syntax, TypeScript compiler API for the first language, optional SCIP import and managed LSP | Compiler evidence and syntax should agree on revision and range. A language server may have incomplete context. Add a second language through the same capability tests. |
| Jobs | Transactional job table, leases, bounded worker pool and explicit dependency graph | Keeps retries and publication observable without a broker. Move to a durable external queue only if measured contention or placement demands it. |
| Local persistence | SQLite with enforced foreign keys, forward/reverse indexes and FTS5. Content addressed files for source snapshots | MARK_2 measured bounded embedded lookup. Pin SQLite driver and verify Node 24 compatibility before coding against its API. The storage benchmark used Node 22. |
| Shared deployment | PostgreSQL candidate, private object storage and a replaceable graph projection | Benchmark policy overhead, concurrent writers, restoration and high-degree queries. Dedicated graph storage and vector engines remain open. |
| Search and generation | Exact lookup and BM25 first. Optional embeddings, reranking and approved model providers | Require a measured improvement on held-out conceptual tasks and an approved data route before sending content. |
| Observability | Structured event log, correlation IDs, metrics and trace export | Record generations, counts, durations, cost and decision codes. Exclude secrets, raw prompts and private code from general logs. |

The [MARK_2 measurements](../../validation/mark-2/results.json) cover selected inputs. SQLite's lower local latency supports a reference store. It does not settle the shared-service database decision. Implement the analysis independently. GitNexus remains a behavioral reference under the [licensing decision](../mark-2/MARK_2-investigation.md).

## Two coordinated flows

### From repository change to published evidence

1. Verify event source, persist a delivery ID and enqueue reconciliation. Periodic inventory comparison repairs missed events. Treat a partial listing as incomplete. Verify a deletion from an authoritative source before removing a member.
2. Resolve the ref to an immutable commit. Capture native host and repo IDs, source roots, dependency locks, build target, ignore policy, generated file policy, analyzer versions and profile digest. A working tree overlay is private and separate from the shared generation.
3. Parse independent blobs in bounded workers. Build one declaration registry per revision and build context. Resolve imports and ownership before confirming calls. Emit coverage records even for skipped inputs.
4. Reconcile cross-repository evidence against a frozen vector of member snapshots. Keep the deployed vector separate from a proposed change vector. An old release can legitimately reference different commits than every current default branch.
5. Validate staged records, object integrity, tenant boundaries, missing references and coverage. Commit the receipt and active pointer atomically. Notify readers only after commit. A failed build leaves the last validated view available subject to current permissions and a freshness notice.

### From a question to an inspectable result

1. Authenticate, establish the tenant, resolve authorized scope and pin a generation. Use the [API](openapi.yaml) to find exact symbol matches. Ask the user to resolve identical names using repository, source range, owner and version.
2. Choose a typed operation. Definition uses symbol lookup. Caller and impact questions use reverse adjacency. Flow uses directed traversal. A conceptual question can use full-text and semantic retrieval. A project question follows required work items through releases and verification.
3. Authorize the source and each prospective expansion, including the evidence that would justify it. Keep unsupported, stale and ambiguous visible inputs as coverage gaps. Restricted topology cannot affect visible hints or totals.
4. Assemble a bounded page of paths, preserve the evidence IDs and report reached depth. Store the remaining frontier with an opaque cursor. Recheck current authorization and policy immediately before disclosing buffered results.
5. The user can open each supporting range in the pinned source. Optional narrative generation receives only approved evidence. The deterministic page remains available if generation fails.

## Enterprise deployment and trust

**Local lab.** Bind the API to loopback. Use a single authorized workspace per local database, synthetic grants, disposable fixtures and local storage. Keep credentials outside indexed trees. Use one publisher per database and bounded readers. Use an isolated scratch area for parsing and staging. The client cannot access database files directly.

**First corporate pilot.** Prefer a customer-controlled environment until the customer approves a data boundary. Place the identity gateway and application in the customer network. Run outbound allowlisted connectors separately from workers. Store encrypted artifacts, policy logs and backups in approved regions. Require delegated user authorization and scoped connector authority. Complete [RO-103 through RO-117](../../validation/mark-2/MARK_2-pilot-protocol.md#2-private-data-gate) before the first private connection, including metadata.

**Shared service.** Derive tenant scope from authenticated context. Use separate tenant partitions, storage prefixes, encryption key references, quotas, job leases and model routes. Validate isolation on UI, HTTP, exports, caches, indexes and background jobs. If using PostgreSQL, test row policies under the real application role including administrative bypass and ownership behavior. Keep historical evidence immutable during retention. Erasure workflows suppress access immediately, expire derived data and replay tombstones before a restored service accepts readers.

**Restricted dependencies.** Default to strict concealment. Show the same workspace-level scope note whether a hidden consumer exists or not. A separately authorized release owner can review a larger scope. An optional opaque review flag is an intentional disclosure and needs an explicit tenant policy and viewer entitlement. Suppress it if authorization is unknown. Never use a stale allow to overcome rate limits. A policy-store cache bypass cannot prove a delayed host revocation has arrived.

**Company adaptation.** Store versioned profiles declaring component roots, package registries, mappings from host and deployment identities, custom extractors, ownership authorities, supported release lines and disclosure policy. Tenant restrictions constrain all project overrides. Preview each mapping change against the previous generation. Require a reviewer for disputed aliases, record the correction and expiry, and rerun affected phases. An unknown framework remains explicitly unsupported until its extraction contract passes fixtures.

## Design package and sources

- [Resolver, graph, storage and failure behavior](internals.md)
- [Interface and graph interaction](interface.md)
- [Delivery sequence and decision gates](delivery.md)
- [Executable local schema](reference.sql) and [OpenAPI contract](openapi.yaml)
- [Architecture validation](../../validation/mark-3/README.md)

The [first-stage specification](../mark-1/MARK_1_Multi_Repository_Code_Intelligence_RAG.pdf), [enterprise plan](../overview/RepOrbis-enterprise-plan.md), [independent experiments](../mark-2/MARK_2-deep-research.md) and [pilot protocol](../../validation/mark-2/MARK_2-pilot-protocol.md) define the goals and acceptance criteria. External references support the proposed boundaries. [OpenAPI 3.1](https://spec.openapis.org/oas/v3.1.0.html) · [SQLite isolation](https://www.sqlite.org/isolation.html) · [SQLite foreign keys](https://www.sqlite.org/foreignkeys.html) · [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
