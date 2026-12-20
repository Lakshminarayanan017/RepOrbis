# MARK_3 | Delivery dependencies

[System architecture](architecture.md) · [Scenario register](../../validation/RepOrbis-scenarios.csv) · [Pilot gates](../../validation/mark-2/MARK_2-pilot-protocol.md)

MARK_3 defines what the components must guarantee. MARK_4 converts these increments into owner-assigned tasks, dependency estimates and acceptance fixtures. The first implementation uses synthetic credentials and local source. A company pilot requires its own approval and validation.

| Increment | Prerequisites | Working outcome and exit evidence | Cases |
|---|---|---|---|
| A. Identity and scope | None | Create two synthetic tenants with colliding repo and symbol names. Verify a visible generation, fresh access checks, uniform inaccessible responses and no shared cache leakage. | RO-001–014, RO-103–117 |
| B. Repository analysis | A | Parse two committed TypeScript repos. Resolve imports, alias and union fixtures, source ranges and failed files. Reproduce the same facts from a clean build. | RO-015–046 |
| C. First impact report | B | Bind a typed client to a pinned contract, preserve an ambiguous second provider and show the path in a table and evidence drawer through the four API operations. Verify controlled pagination and permission changes. | RO-047–054, RO-103–109, RO-118–124 |
| D. Multi-hop and incremental refresh | C | Extract HTTP, event and dataset links from fixtures. Test cycle, candidate, fanout and version mismatch. Replay body, inferred interface, branch and configuration edits. Compare refreshed facts against clean rebuilds. | RO-015–030, RO-047–064, RO-118–130 |
| E. Deployment and release proof | C plus trusted fixture records | Extend evidence schema to build, signed artifact, rollout and runtime observations. Reject unsupported joins. Show canaries, rollback and separate review, operational and business roles. | RO-065–089 |
| F. Pilot authorization | Applicable A–E checks | Complete the three-part partner readiness audit. Pass RO-103–117 on all enabled surfaces using synthetic data and obtain recorded sign-off before private access. Validate approved historical change and outage drills. | RO-103–117, RO-118–130 |
| G. Commercial evaluation | F and approved scope | Run the matched task protocol against current workflow and a connected agent. Test optional generated explanations separately. Decide whether evidence justifies expansion. | Pilot protocol sections 3–5 |
| H. Managed actions | Separate write authorization and successful read-only pilot | Dry run, explicit approval, scoped change, reconciliation after interruption and independent verification. No writes through the read API. | RO-090–102 |

## First implementation package for MARK_4

Use synthetic web and payments repositories. Include an unrelated API exposing the same route and a shadowed or untyped field reference. Lock the client package to a declared contract snapshot. Keep deployment data absent for the first run. The output must show one confirmed consumer path, an unresolved visible reference, unknown deployment and no approval. The [example](../../validation/mark-3/example.json) is the target response. Derive that response from source in the running system.

1. Make generation publication and evidence storage work locally. Test missing evidence, mixed revisions, stale writers and an interrupted transaction.
2. Parse source into the registry and persist individual occurrences. Compare with the [semantic fixtures](../../research/mark-2/semantics.cjs). Include missing or misconfigured language tooling.
3. Resolve contract identity and construct upstream paths. Test colliding providers, restricted intermediaries and changes to the effective visibility between pages.
4. Wire symbol lookup, impact and evidence inspection into the [interface](interface.md). Verify the user can explain each finding with the model disabled.
5. Repeat after swapping only the deployment digest, then after an access revocation. Prove source facts and serving permissions have separate lifetimes.

## Decisions to reopen with evidence

| Open choice | Experiment | Decision owner role |
|---|---|---|
| Shared relational store versus graph projection | Concurrent tenant workload, dense hubs, representation size, complete enumeration, restore and permission filter parity | Storage engineering |
| First corporate language and host | Partner stack, known ground truth, adapter gaps, setup cost and approved data routes | Pilot service owner |
| Index publication and retention windows | Real update frequency, replay needs, provider quotas, recovery objectives and retention policy | Operations and security |
| Approved model and deployment | Test deterministic evidence, local and approved hosted models on the same facts. Measure unsupported statements, latency and total cost. | Product and security |
| Shared SaaS versus self-managed | Customer identity, network, key custody, residency, operational support and cost constraints | Platform sponsor |
| Display font and graph renderer | Confirm asset rights, legibility, keyboard support and low-end hardware performance | Product design |

No milestone earns production status through documentation or fixture counts alone. Record observed results by generation, build, test data, actor and environment under validation/mark-3 or the subsequent implementation stage. Retain earlier research separately.
