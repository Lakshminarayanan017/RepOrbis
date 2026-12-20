# MARK_4 | First build specification

A service owner asks whether removing Payment.amount_cents could break checkout. The first demonstration must independently derive a typed caller, leave an untyped read unresolved, and explain why production exposure is unknown. It must work offline with model access disabled.

[Plan](implementation-plan.md) · [Task list](backlog.csv) · [Acceptance procedure](../../validation/mark-4/README.md)

## Proposed module boundaries

| Tasks | Proposed code location | Responsibility and test seam |
|---|---|---|
| A01, A07 | packages/contracts and apps/{api,worker,web} | Pin Node 24 and TypeScript, dependency lock and compiler settings. Generate request types and runtime validators from the [API contract](../mark-3/openapi.yaml). Fail CI on drift. Start each shell from a clean checkout. |
| A02–A04, A06 | packages/identity and packages/policy | Map fixture aliases to tenant, host and native repository ID. Resolve principal and grants on the server. Inject a controllable authority and clock for denial and expiry tests. |
| A05, B04 | packages/store and apps/worker | Migrate the [SQLite schema](../mark-3/reference.sql). Fence each job by lease and expected generation. Publish only complete snapshots. |
| B01–B03, B06 | packages/inventory, syntax, resolver and index | Read Git objects, parse in workers, resolve references with TypeScript and persist individual occurrences and proof dependencies. |
| B05, C01–C03 | apps/api and packages/bridge, impact | Serve four Fastify operations. Bind a package export to a provider snapshot and traverse only authorized evidence. |
| C04–C06 | apps/web | React and Vite, one selection state for table, graph and citations. Mock transport only in tests. |
| C07 | Integration tests beside the consuming modules | Launch a fresh store, worker, API and browser. Verify the [expected response](../../validation/mark-3/example.json) through the public interface. |

## How to derive the answer

1. **Freeze inputs.** Load the selected fixture manifest from an approved root. Resolve every pin before starting. Include tenant, profile version, package mapping, parser settings and analyzer version in the generation inputs. Read blobs at the pinned tree even if HEAD differs. Reject traversal outside the root, skip unsupported links and oversized files with diagnostics, and never run repository scripts.
2. **Establish identity.** Separate the two providers even where the exported type is byte-identical. Key each occurrence by repository identity, revision, path, declaration owner, kind and source span. Share parsed bytes only within permitted boundaries. Persist each path independently. Preserve line and byte ranges for exact evidence.
3. **Resolve semantics.** Tree-sitter locates candidate calls and property reads. Build a TypeScript program over the pinned virtual files. Resolve the fixture package through the exact registry, version, export, file and provider revision in the profile. Follow aliases and the awaited return type. Require the property declaration to resolve to the selected field. Retain ambiguous unions and any as candidates. Missing tooling or binding leaves a diagnostic and incomplete coverage.
4. **Build claims.** Record checkout CALLS pay from line 3. Record pay READS_FIELD Payment.amount_cents from line 4 and the provider declaration. Bind the profile revision as a derivation dependency. The legacy read on line 5 is a distinct unresolved occurrence even when the UI cites the same five-line excerpt. Route equality alone cannot confirm either provider. The fixture route descriptor is a local test format. It conveys no deployment evidence.
5. **Publish atomically.** Stage all rows outside the current generation. Check revision consistency, required evidence, lease and current pointer in one transaction. On conflict discard the attempted publication. Preserve the previous readable generation. Compare canonical facts after removing transient IDs and sorting by occurrence.
6. **Trace inbound.** Start at the selected provider field. Follow eligible inbound edges through pay to exported checkout. Group by consumer and return one ordered witness with alternative permitted proofs retained. Track nondominated local-hop and boundary-crossing costs per occurrence and environment as specified in [internals](../mark-3/internals.md). Never traverse an ambiguous edge. Filter endpoints, edge and all its proof before queueing it. A hidden route cannot shorten a visible path.
7. **Resume safely.** Store frontier, visited costs, proof and accumulated limitations server-side for up to five minutes. Bind the cursor to actor, tenant, generation, profile, request and permission epoch. Recheck before expansion and delivery. On changed context invalidate the cursor. Mark a budget stop incomplete even when no continuation survives.
8. **Render the evidence.** Fetch current generation, look up the exact field, disambiguate by repository, request impact, then fetch each allowed citation afresh. Keep opaque handles separate from labels. If the response cannot supply an authorized label, show the permitted evidence location and record a contract gap. Never hardcode the example names into the app.

## Interface and stop conditions

Follow the [interface](../mark-3/interface.md) and [visual direction](../overview/project_view.md). Use near-black surfaces, violet emphasis and angular display lettering with verified asset rights. Reserve readable text for evidence and diagnostics. Use Graphology and Sigma for the selected witness only. Supply equivalent keyboard navigation, visible focus, text state labels, reduced motion and table fallback. Test an unavailable WebGL context.

Display authorized scope, partial coverage, ambiguous evidence and unknown deployment alongside the finding. Keep release approval unavailable. On an uncertain grant suppress results, cancel pending requests and clear visible evidence. Use the same visible behavior for hidden and absent objects. Defer optional opaque review until explicit policy and tests exist.

Stop at C07 if the edited source still reports the original finding, a hidden provider changes the visible count, or a citation cannot be reopened at its pinned lines. Runtime verification begins at E01 with a new evidence variant. A digest-only change then has to alter exposure independently of the source graph.
