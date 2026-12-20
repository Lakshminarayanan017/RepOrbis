# MARK_4 | Engineering plan

**Decision for the sponsor** — Fund a local, read-only investigation first. A service owner considering removal of Payment.amount_cents must be able to see the affected caller, inspect both sides of the evidence and distinguish an uncertain reference from a verified consumer. No deployment or release decision is possible from this source-only demonstration.

The [backlog](backlog.csv) translates the [architecture sequence](../mark-3/delivery.md) into 40 proposed tasks. Start MARK_5 with A01 and A02. [First build](first-build.md) defines the implementation boundary and [verification](../../validation/mark-4/README.md) defines the handoff. MARK_1 supplies design ideas. Every required indexing, storage, search and evidence capability still needs working code.

## Staffing and order

Low and high are engineering estimates in person-days including local tests and review. They assume one TypeScript stack, simulated adapters, one fixture per supported pattern and reuse of the MARK_3 contracts. Owner means accountable role. Assign a named engineer and a different reviewer on pickup. Requires lists immediate completion dependencies. Independent design and fixture work can overlap, while integrated demonstrations must follow stage order.

| Phase | Days | Exit decision |
|---|---|---|
| A | 15-24 | Platform demonstrates two isolated tenants, complete publication or rollback and grant enforcement. Analysis locks the fixtures and contract validators. |
| B | 16-28 | Analysis reproduces pinned source facts and diagnostics twice. Platform demonstrates job recovery, lookup and proof reads. |
| C | 18-31 | Quality witnesses the complete live journey, negative controls and revocation. Stop if the graph and table disagree. |
| D | 30-53 | Compare incremental and full facts across profile changes, multi-hop edges and high fanout. Reopen the storage choice if enumeration or isolation fails. |
| E | 18-33 | Accept runtime evidence only after independent build and workload verification. Test a digest swap, canary and rollback with unchanged source. |
| F | 16-32 | Security decides access at F03. F04 verifies only the approved historical scope and recovery. |
| G | 15-30 | Product evaluates matched decisions and cost. Continue only with sufficient evidence of improvement and no safety regression. |
| H | 14-29 | Require separate write authorization. Exercise interruption, stale approval and idempotent resumption in a sandbox. |

**First build** A-C totals 49-83 person-days across 20 tasks. With unconstrained staffing the dependency chain alone takes 24-41 working days under the two estimate sets. A01 → A03 → B01 → B02 → B03 → B06 → C01 → C03 → C06 → C07 determines that bound. With two interchangeable contributors the workload alone takes at least 25 or 42 working days respectively. Shared specialists, review queues and waiting increase elapsed time.

**Planning range** A-H totals 142-260 person-days with dependency-only durations of 71-132 working days. D and E can proceed together after C07. G01 can prepare synthetic retrieval tests after D06. F04 and G02 require F03. G03 needs both results. H requires a successful G03 and separate authorization even when the task graph is satisfied. Later estimates cover representative cases only. Partner procurement, connector certification, participant time, production infrastructure and ongoing operations need separate estimates.

The [pilot protocol](../../validation/mark-2/MARK_2-pilot-protocol.md) allocates 40 engineer-days and 8 specialist days to a four-week feasibility exercise at an illustrative ₹9.2 lakh ceiling. Keep that decision separate from implementation. For an illustrative first-build labor budget, classify Security and Quality as specialists (4-7 days at ₹20,000), all other A-C work as engineering (45-76 days at ₹15,000). That gives ₹7.55-12.80 lakh before infrastructure or contingency. Re-estimate after B06 using actual parser effort, unresolved bindings and replay costs. No spending or delivery date is approved.

## Admission and expansion

1. Use the [scenario register](../../validation/RepOrbis-scenarios.csv) as the test specification. Each backlog reference assigns investigation responsibility. A task can address a subset. Close a scenario only when its own acceptance check has evidence for the supported profile. Record unsupported and untested cases separately.
2. At D02 add a second company layout by changing a versioned profile. Map host identity, component roots, package authorities, contract sources, routing, ownership precedence and unsupported features. Run the original profile unchanged. A mapping conflict must surface as uncertainty. A new protocol needs an adapter and regression suite.
3. Before selecting a deployment pilot require a 3/3 sanitized self-audit covering immutable build-to-running provenance, an explicit interface and dated ownership. Before any private metadata require all RO-103 through RO-117 on every enabled surface, evidence of disabled paths and signed scope from security lead and customer data owner. Recheck changes. Isolate failed outputs and suspend affected access.
4. Freeze the MARK_2 thresholds before evaluation. Compare the same authorized evidence and matched tasks across current practice, RepOrbis and a connected coding agent. Track time to a correct decision, missing consumers, false certainty and reproducibility. Score generated explanations separately. If generation is disabled, record that outcome and evaluate the deterministic workflow independently.
5. A failed gate blocks its downstream capability. An inconclusive study stays inconclusive. Maintain read-only operation until separately approved action tests pass. A human retains release authority.
