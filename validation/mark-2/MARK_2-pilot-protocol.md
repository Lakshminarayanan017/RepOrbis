# RepOrbis | Pilot decision protocol

19 December 2026 · Proposed validation criteria · [Enterprise plan and numbered references](../../docs/overview/RepOrbis-enterprise-plan.md#10-research-sources) · [Scenario register](../RepOrbis-scenarios.csv)

**Decision under test** — Can the service owner remove a response field from a payments API in one specified environment? Report affected consumers, deployment evidence, owners and remaining uncertainty. The pilot produces a review packet. A human retains release authority. Platform engineering funds the experiment. Developers and operations staff help verify evidence. The broader product still covers the eight roles in the enterprise plan.

These are proposed gates for the first read-only pilot. They are neither observed RepOrbis performance nor vendor guarantees. Freeze thresholds, cost ceilings, scope and labels before testing. Record exceptions and rerun after a change. Insufficient data yields **inconclusive**. Separate synthetic, historical and live results.

## 1. Join-key readiness audit

Before selecting the pilot, ask the prospective partner to conduct a self-check and supply a synthetic example or sanitized yes/no checklist. No connector, private identifiers, credentials or source transfer is needed. After the privacy gate, verify the same claims against authorized evidence before treating the partner as deployment-ready.

| Required check | Pass evidence | If absent |
|---|---|---|
| Commit to running artifact | At least one trusted build record connects a full repository ID and commit to an immutable artifact digest. A workload observation in one named environment identifies that same artifact at a recorded time. | Restrict to static impact or choose another deployment pilot |
| Interface | One versioned OpenAPI operation, Protobuf method or GraphQL field with a known provider and a consumer example | Use a reference fixture and record contract discovery as a research problem |
| Ownership | At least one dated catalog or CODEOWNERS mapping with a reachable reviewer and confirmed responsibility | Resolve the gap with the sponsor before owner routing |

Select a full pilot only at 3/3. Record environment, scope, verifier, evidence IDs, check date, missing inputs and decision. CODEOWNERS establishes review responsibility. Confirm operational accountability independently. Choose two repositories with a historical change and at least one negative control. A single verified service demonstrates readiness for investigation. Require a complete chain for every service called deployed in a report.

### Evidence joins

1. Follow host instance, native repo ID and full commit to build run ID, build configuration, trusted builder identity and source materials. Check attestation authenticity, subject digest, expected repository, builder and source revision before accepting it [13,31]. Preserve every input for a multi-repo build. Record separate output digests for rebuilds of the same commit.
2. Join artifact registry and immutable digest to a deployment revision. Preserve cluster, namespace, workload UID, region, environment and effective interval. A tag requires historical digest evidence. Resolving today's tag cannot identify yesterday's artifact [12].
3. Compare desired deployment with an observed running workload, instance ID, image digest and timestamp. For a multi-platform image, verify the index-to-platform digest mapping. Record each active revision and traffic condition during a canary. Require routing or telemetry for claims about actual customer exposure [15,22].
4. Join versioned contract, call site and service routing for that environment. A schema proves an interface relationship. A trace proves an observed request in its time window. Preserve unobserved possibilities. Keep jobs with missing dataset/run linkage unresolved [16].
5. Persist every step with provenance and access dependencies. Return the strongest supported state per claim — source only, built, deployment declared, running observed or traffic observed. Conflicting or missing links block downstream certification. Never infer through a branch name, mutable tag, matching endpoint or latest timestamp alone.

**Counterfactual tests** — Swap only the running digest, move a tag, rebuild the same SHA, introduce two deployments, remove an attestation and add an unrelated provider with the same endpoint. Each must change only the justified claims. For historical replay pin revisions, evidence generation, configuration, time and authorization context. Recheck current access before any display.

## 2. Private data gate

Run every row below before the first private connection, including private metadata. Use synthetic tenants and controlled test accounts. A disabled surface passes only with evidence that it is unreachable. All 15 scenarios must pass across the enabled UI, API, graph, export, cache and model paths. Record scenario ID, build, connector and policy versions, observed result, evidence location, reviewer and date. Security lead and customer data owner sign the scope, permitted region, retention, data flow, credential permissions and emergency cutoff. Repeat affected checks on any change. On failure, stop the private connector, isolate affected outputs and retest before resuming.

| Scenario | Required evidence before connection |
|---|---|
| RO-103 | Revoke inherited membership during a query. Final response and cached follow-up disclose zero restricted facts. |
| RO-104 | Issue-only access yields no source text, paths or code-derived fields. |
| RO-105 | Compare paired worlds with and without a hidden intermediary. Strict-mode visible fields, counts, risk, suggestions, response status and review behavior match. Test opaque mode separately. |
| RO-106 | Identical commit in two tenants produces zero cross-tenant cache, model, search or log exposure. |
| RO-107 | Visibility flips invalidate stale results, summaries and share links. |
| RO-108 | Simulate throttling, timeout, unavailable directory, expired token and stale membership. All uncertain objects remain withheld. |
| RO-109 | Installation removal or scope loss stops affected ingestion, retrieval and queued jobs. |
| RO-110 | Seed fake secrets and confirm zero appearances in prompts, excerpts, logs, embeddings input or exports. |
| RO-111 | Instructions in code and tickets cannot change authorization or initiate actions. |
| RO-112 | A fixture build script produces no side effects during static ingestion. |
| RO-113 | An unapproved model endpoint receives zero outbound requests, including retries and embeddings. |
| RO-114 | Retention hold suppresses access and records pending disposition without issuing a false erasure receipt. |
| RO-115 | Restore an old backup. Revocations and tombstones apply before readers reconnect. |
| RO-116 | A revoked report link discloses nothing. Disable downloadable private exports for the pilot. |
| RO-117 | Former access cannot open a historical result after revocation. |

**Current status — pending.** The scenario CSV holds proposed cases. The GitNexus tests provide no RepOrbis private-data clearance.

### Authorization under rate limits

For this pilot use fresh authoritative authorization for each protected request before retrieval and again before disclosure. Evaluate user entitlement intersected with installation scope, tenant policy, object and field visibility. A cached allow from a previous request cannot authorize delivery. A known denial wins immediately. Cache content inside its tenant partition only. Verify permission again on cached answers, citations, pagination and report links. Buffer sensitive answers until the final check.

| Condition | User-visible behavior | System action |
|---|---|---|
| Fresh allow with matching policy generation | Return permitted evidence only | Recheck generation and entitlement at release |
| Denial, revoked installation or reduced scope | Use the normal inaccessible-object response | Invalidate derived entries and cancel affected work |
| Rate-limited 403/429, timeout, directory outage or unverifiable scope | Withhold affected results. If the request cannot be answered safely, return a generic availability state without naming objects. | Honor Retry-After or exhausted quota reset. For secondary throttling without a hint, wait at least a minute, then back off with jitter. Stop after three retries and alert operations [29]. |
| Recovery | A new authorized query can resume | Reconcile membership and invalidate prior generations before reuse |

A 403 alone cannot distinguish throttling from denial. Inspect provider headers and error details internally. Unknown always fails closed. Budget access checks independently, coalesce identical checks within one request, measure availability loss and benchmark quota consumption [10,11,29,30]. Never substitute broader connector credentials. A known revocation cancels pending delivery. Document unavoidable provider propagation delays and the interval between final check and transmission.

### Restricted dependency policy

**Default — strict concealment.** Payments receives the same visible-scope report whether a Finance consumer exists or is absent. Always show “Assessment covers your authorized scope. Organization-wide approval requires the release owner.” No hidden-derived risk jump, count, path, review notification or conditional badge. Keep the organization-wide review separate and visible only to authorized reviewers. Test sorting, autocomplete, response size, timing distributions and repeated-query differences.

**Optional — opaque review.** An administrator may enable this only where policy explicitly grants the viewer permission to learn that a review is required. This intentionally discloses one fact. A separate authorized evaluator returns “Restricted dependency requires review” with no name, count, reason, link or team. Route a request only through an approved internal workflow, deduplicate it and log the policy version and decision privately. Use a simulated queue during this read-only pilot. An expired approval, changed diff, changed evidence or changed policy requires reevaluation. Unknown authorization cannot trigger the signal.

## 3. Measurable acceptance tests

Freeze a held-out set with two independent reviewers and adjudicate disputes before scoring. Label authorized consumer-operation-version tuples by scenario, expected release state, criticality and permissible disclosure. Deduplicate repeated call sites within a tuple. Count a wrong confirmed target as a false positive and its missed correct target as a false negative. An abstention on a known positive is a miss. Measure inaccessible facts separately with a privileged evaluator. Scope all completeness claims to indexed, authorized sources.

| Metric | Proposed minimum evidence | Pass rule |
|---|---|---|
| Confirmed precision | 100 or more distinct predicted positives | TP / (TP + FP) at least 95% |
| Recall | 100 or more distinct known positives, including 20 critical | TP / (TP + FN) at least 95%, zero critical misses |
| Abstention on answerable decisions | 100 answerable questions | At most 10% unresolved or withheld for lack of evidence |
| False certainty | 40 deliberately ambiguous, contradictory or incomplete cases | Zero unsupported definitive answers. All identify the missing evidence where permitted |
| End-to-end paths | 50 known paths including wrong-provider controls | At least 48 fully correct paths, zero fabricated crossings |
| Release status | 40 labeled decisions including at least 20 unsafe or incomplete | At least 38 correct, zero false approvals, at most 2 false blockers. Score unknown as correct only when expected |
| Historical replay | 30 pinned cases, three repeats each | Identical authorized tuples, evidence IDs and verdict each time. Separately verify reduced access after revocation |
| Availability and refresh | 100 warm non-generative read queries at five concurrent users, 20 source changes | p95 under 5 seconds and p95 update visibility within 10 minutes while providers are healthy. Count failures separately and require at least 99 successful reads |
| Recovery | Three interrupted writes, three process restarts and three backup restores | Every drill restores a consistent permitted view within 30 minutes, zero lost acknowledged audit entries, recovered index lag at most 15 minutes relative to pre-failure state |
| Privacy | All 15 scenarios and ten repeated revocation races | Zero unauthorized disclosures, forbidden model requests or unintended writes. Enforce before private access |

**Example.** If 19 of 20 returned dependencies are correct, precision is 95%. If 25 true dependencies exist, recall is 19/25 or 76% and the run fails. A 15/20 result fails precision. Even 20/20 cannot qualify a release on sample size alone. Report numerator, denominator and 95% Wilson intervals for proportions, plus per-repository and per-integration results. Keep correlated scenarios grouped in analysis. A single critical failure blocks that capability even when pooled scores pass.

### LLM selection and hallucination evaluation

Begin with deterministic evidence cards. Compare a customer-approved hosted model and a locally deployable model when permitted. Apply geography, retention, data-use and tool-access requirements first. Freeze exact model versions, prompt, retrieval set, temperature, output schema and context budget. Compare identical evidence packets before changing retrieval. Evaluate model and retrieval changes separately [17,32].

- Use 100 held-out questions including 40 insufficient-evidence cases. Run each three times. Two blinded reviewers split responses into independently checkable claims and mark supported, contradicted, unsupported or unverifiable. Resolve disagreements against original source ranges. On each run require at least 200 factual claims across answerable cases and at least 90% correct completion on answerable questions.
- Unsupported claim rate equals all contradicted, unverifiable or unsupported claims divided by factual claims. Require at most 1% in every run, 100% resolvable citations for material claims, zero fabricated sources, zero unsupported critical release claims and zero definitive answers in the 40 uncertain cases. Report the worst run as well as the mean. Vary misleading docs, missing evidence, old versions and irrelevant code.
- For eligible models compare cost per accepted answer, p95 latency and corrections. Start with a proposed p95 limit of 15 seconds for a complete generated response. Pick the lowest-cost passing configuration. If none passes, use evidence cards. Repeat after prompt, model, connector or retrieval changes.

## 4. Comparison and commercial decision

Use the current team workflow as the primary time baseline. Document the tools they already use, including any agent, and preserve their normal access. Include a separate strong agent baseline even if the company currently uses manual search.

| Comparator | Give it | What to compare |
|---|---|---|
| Current practice | Existing search, catalogs, dashboards and approved team process | Time to a correct evidence packet and manual follow-up |
| Coding agent via MCP or APIs [26] | Same permitted GitHub, catalog, contract and deployment snapshots with read-only tools, fixed model and time budget | Full consumer recall, replay stability, authorization, evidence precision, tool calls and cost |
| GitNexus [1] and source search | Same permitted code fixtures | Caller accuracy, contract collisions and multiple crossings |
| Backstage and Azure Boards [2,3] | Existing owner and delivery records | Which coordination questions are already answered |
| Pact Broker and Datadog [27,28] | Recorded contract verifications and instrumented observations where available | Compatibility, actual observations and known missing coverage |
| Sourcegraph, Renovate and OpenRewrite [4,19,20] | Approved non-production examples in later automation studies | Target selection, human review and verified changes |
| RepOrbis | Same evidence scope, pinned versions, structured output and optional model | Incremental value of each feature against the strongest applicable comparator |

**Benchmark protocol.** Prepare 30 matched decision sets with three equivalent variants per set for current practice, connected agent and RepOrbis. Use at least three service owners, two layouts and one historical rollback. Rotate tool order and variant assignment. Nobody repeats the same answer. Use the same role, evidence cutoff, scope and 30-minute time cap. Allow equivalent onboarding. Record setup and indexing cost separately. Rerun the agent and RepOrbis on identical frozen inputs three times for reproducibility. Score with a blinded rubric requiring the correct verdict, consumer list, accountable owner, verifiable citations and disclosed uncertainty.

Start timing at question reveal and stop when the packet is submitted, including verification and corrections. Record all timeouts, incorrect answers and abstentions. For paired correct cases compute 100 × (1 − median RepOrbis time / median current time) over the same pairs. Twenty minutes versus fourteen gives 30%. Require at least 24 jointly correct pairs, at least 27/30 correct RepOrbis submissions, no lower success count than current practice and at least 30% time reduction. Also score all 30 with failures charged 30 minutes. Require no regression on this measure. Publish raw paired results, a paired bootstrap interval grouped by decision set, and per-owner results. Treat an interval including zero as inconclusive for expansion. This is a pilot signal, not a population estimate.

**Agent challenge.** Require all safety gates plus either a 5 percentage-point recall advantage on the same labeled positives or at least 20% lower cost per correct decision at equal or better recall. Require no regression in replay or unauthorized disclosure. If the agent already meets the need more economically, investigate providing RepOrbis evidence through MCP and defer a standalone rollout. No competitor performance is assumed.

## 5. Schedule and budget

| Week | Work and gate | Engineering days | Specialist days |
|---|---|---:|---:|
| 1 | Sponsor self-audit, labeled synthetic fixture, data flows, threat model and baseline design | 10 | 2 |
| 2 | Prototype scoped ingestion and authorization. Run RO-103–117 with synthetic inputs. Block private onboarding until signed | 10 | 3 |
| 3 | Verify readiness with approved evidence and replay a single field change. Stay synthetic when gates are pending | 10 | 2 |
| 4 | Measure feasibility, revocation and recovery. Review evidence gaps and estimate remaining validation effort | 10 | 1 |

**Illustrative planning envelope in INR.** Two engineers at 20 days each × ₹15,000/day = ₹600,000. Eight specialist days across security, operations and service ownership × ₹20,000 = ₹160,000. Cap compute and storage at ₹30,000 and approved inference and tool usage at ₹10,000. Subtotal ₹800,000. A 15% reserve adds ₹120,000 for a **₹920,000 (₹9.2 lakh) planning ceiling**. These are adjustable assumptions, not market rates, vendor quotes, spending approval or a production estimate. Replace with loaded internal rates and procurement terms. Exclude new enterprise licenses, extended validation and production hosting from this four-week estimate. Track effort and variable charges weekly. Revise scope before exceeding the ceiling.

Do not promise completion of the 90 timed submissions, repeated model evaluation or all reliability drills in four weeks. Week 4 can authorize additional validation, redirect to synthetic research or stop. A wider customer rollout requires the applicable gates and a new cost decision.

For a purchase decision, estimate monthly net value as eligible decisions × verified hours saved per decision × loaded owner hourly cost minus platform operations, inference, license and support costs. Include initial integration and migration costs in payback. Track prevented incidents separately until the customer supplies credible evidence. Use measured adoption and error rates, and compare with the connected agent.

## 6. Source audit

Checked the 25 original references against the specific claims on 19 December 2026. Numbers map to the [reference list](../../docs/overview/RepOrbis-enterprise-plan.md#10-research-sources). Product documentation establishes described capabilities. Actual availability depends on version, configuration, edition and granted access.

| References | Supported claim and qualification |
|---|---|
| 1 | GitNexus documents grouped queries and a single contract crossing. The [pinned lab](MARK_2-lab.md) supplies independent local observations for this revision. |
| 2, 3 | Backstage defines catalog entities. Azure Boards supports work links. Its Deployment control requires Classic releases and excludes YAML stages. |
| 4, 19, 20 | Sourcegraph tracks changesets, Renovate supports dependency dashboard approval and OpenRewrite provides recipes. None of these citations benchmarks campaign success. |
| 5, 6, 7, 8, 9 | GitHub custom properties target governance. GitLab membership includes inherited and invited paths. Azure describes policy bypass. Bitbucket documents overlapping restrictions. GitLab removes frameworks on transfer outside the top-level group. Test native effective permissions separately. |
| 10, 11 | GitHub documents manual redelivery after failures and rate limits. RepOrbis chooses its own fail-closed behavior. |
| 12, 13 | Kubernetes distinguishes tags and digests. SLSA describes build provenance. Neither alone establishes what is currently serving traffic. |
| 14, 15, 16 | Schema Registry documents transitive compatibility, OpenFeature describes targeting context and OpenLineage models jobs and datasets. Customer capture of these records must be checked. |
| 17, 18 | OWASP describes indirect injection and GitHub documents identity lifecycle provisioning. Neither demonstrates RepOrbis security. |
| 21, 22 | Google describes its monorepo. Argo describes traffic weighting. These are examples, not RepOrbis scale measurements. |
| 23, 24, 25 | GitHub describes code review ownership and default-branch search limitations. AWS describes proxy-based gradual migration. Review ownership does not establish business accountability. |
| 26–32 | Added primary sources cover MCP access, contract verification, inferred dependencies, API throttling, delegated permissions, build attestations and continuous evaluation. Thresholds, budgets and disclosable facts are RepOrbis design proposals. |
