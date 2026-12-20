# RepOrbis | Enterprise repository and project management

**Executive decision | 19 December 2026 | Proposed feasibility study**

Fund a four-week read-only experiment for **the service owner deciding whether to retire an API field**. A missed consumer can break a release. The owner needs a list of affected applications, evidence of which versions are running, responsible teams and unresolved risks. Platform engineering sponsors the trial. The wider platform remains a long-term investment in company-wide repository management.

Start with two owned repositories, one HTTP contract, one environment and one historical change. Budget 40 engineering days plus 8 specialist days and capped infrastructure costs. The commercial test is whether the owner reaches a correct, auditable answer at least 30% faster than today and gains measurable value over a connected coding agent. Approve a wider trial only after access, accuracy and operating-cost checks pass. [Pilot protocol and budget](../../validation/mark-2/MARK_2-pilot-protocol.md)

**Current status.** MARK_1 specifies the system we still need to build. MARK_2 exercised an external tool on synthetic repositories. RepOrbis has no working indexer or customer deployment in this folder. The [130 scenarios](../../validation/RepOrbis-scenarios.csv) are proposed tests. The [investigation](../mark-2/MARK_2-investigation.md) and [lab record](../../validation/mark-2/MARK_2-lab.md) establish a reference point. All thresholds below are proposed engineering decisions awaiting validation.

### What must be built from MARK_1

| Milestone | Capability and dependency | Pilot use |
|---|---|---|
| M0 | Choose a decision, owner, scope, permissions and labeled examples | Check provenance readiness before selecting a pilot |
| M1 | Read an approved revision and parse files into source-located facts | Report failed and unsupported files |
| M2 | Give declarations stable identities and order analysis stages by dependency | Keep duplicate names distinct across snapshots |
| M3 | Resolve imports, scopes, types and calls from M2 facts | Enumerate callers with evidence and ambiguity |
| M4 | Add compiler indexes or language-server assistance for hard M3 cases | Optional for the first fixture. Require validation before claiming additional precision |
| M5 | Traverse resolved facts for paths and change impact | Start with reverse callers and HTTP routes |
| M6 | Retrieve and explain source evidence | Start with structured output. Evaluate generated summaries separately |
| M7 | Refresh affected facts and isolate revisions | Pin revisions from M1. Require rebuild parity before enabling incremental updates |
| M8 | Connect independently indexed repositories through versioned contracts | Trial one HTTP crossing after M3 and basic M5 work. Broader routing follows |
| M9 | Operate securely and recover from failures in a real pilot | Test access, isolation, deletion and recovery before private connection. Expand operational hardening with deployment scope |

## 1. What the company should be able to do

| User | Recurring decision | Product output | Evidence of value |
|---|---|---|---|
| Developer | Where does this feature run and what might my PR affect? | Source trace, changed contracts, consumers, candidate tests and gaps | Time to correct answer and missed dependencies |
| Service owner | Can I retire this endpoint or library? | Deployed consumers, support window, external exposure, owner attestations | Unexpected breakages and time to retirement |
| Engineering manager | Which teams block this release? | Required changes, dependencies, outstanding decisions and delivery evidence | Time to identify blocker and secure a decision |
| Program manager | Which part of this initiative reached customers? | Work items linked to changes, builds, rollouts and verification by cohort | Agreement with audited release state |
| Platform team | Which repositories need a standard and which can adopt it safely? | Eligible population, exceptions, preview, rollout waves, drift and receipts | Time to verified adoption and manual corrections |
| Operations | What changed on this incident path? | Time-specific deployment and dependency diff with possible causes | Time to identify relevant changes |
| Governance team | Who could approve or bypass a rule, and what happened? | Effective policy, applicable grants, actual decisions and dated audit evidence | Accuracy against native records and evidence preparation time |
| Portfolio lead | Which critical systems lack accountable owners or rely on retiring components? | Authorized portfolio inventory with aging, uncertainty and owners | Reduction in verified orphaned systems and overdue exceptions |

Support search, source inspection, timelines, dependency maps, saved views, APIs and review integrations. Let managers inspect the evidence beneath each status. Avoid ranking individuals by commits, lines changed or ticket counts. Use delivery outcomes at the team or system level.

## 2. What existing tools establish

The following are observations from public documentation. Numbers refer to the sources at the end. Product differentiation remains a hypothesis to test with buyers.

| Existing capability | Implication for RepOrbis |
|---|---|
| GitNexus documents grouped search, cross-repo impact and a trace through one HTTP contract link [1]. | Benchmark it on the same fixtures. Test multiple transitions, queues, data stores, region-specific routing and incomplete evidence. |
| Backstage models components, systems, APIs and resources [2]. Google describes a very large monorepo [21]. | Import existing catalogs. Make a deployable unit independently addressable inside a repository. |
| Azure Boards links work to builds and releases. Its Deployment control requires Classic release pipelines and excludes YAML release stages [3]. GitHub code search documents default-branch coverage limitations [24]. | Reuse explicit work links and index the actual release revisions under investigation. |
| Sourcegraph tracks batches of host changes [4]. Renovate has approval controls [19]. OpenRewrite provides transformation recipes [20]. | Integrate existing change engines where appropriate. Focus RepOrbis on target selection, downstream impact, approval and post-change verification. |
| GitHub supports metadata-targeted governance [5]. GitLab exposes inherited membership and framework behavior on project moves [6,9]. Azure distinguishes bypass types [7]. Bitbucket has project branch restrictions [8]. | Define portable policy goals. Evaluate each host’s effective semantics, plan and version independently. |
| Kubernetes, SLSA, rollout tools and feature flags describe different parts of release identity and exposure [12,13,15,22]. | Track source, built artifact, deployed artifact, routing and user exposure separately. |
| GitHub Copilot can use MCP servers for external data and tools [26]. | Compare the same authorized sources through a read-only agent. Score missed consumers, scope errors, replay and cost. |
| Pact Broker evaluates compatibility with deployed application versions using recorded verification results [27]. | Compare decisions on tested contracts and missing verifications. Import results where available. |
| Datadog can infer dependencies from instrumented services [28]. | Compare runtime observations with static reachability, including a rarely scheduled client absent from the sample. |

**Commercial hypothesis.** A service owner may pay for an exhaustive, repeatable investigation within a declared scope, with current access controls and evidence for each finding. Test the hypothesis against the customer's existing tools and a connected agent. Prefer integration if they already meet the decision criteria. [Comparison protocol](../../validation/mark-2/MARK_2-pilot-protocol.md#4-comparison-and-commercial-decision)

## 3. Model the company without imposing one repository layout

Use a typed graph with multiple overlapping views. A hierarchy alone fails when a service spans several repositories or a single repository serves several products.

| View | Entities and relationships | Rule |
|---|---|---|
| Organization | Tenant, division, team, principal, role, contractor, directory group | Membership, permissions and responsibility have separate effective dates |
| Portfolio | Product, initiative, project, milestone, work item, release, dependency | Many-to-many links with explicit scope and required versus optional work |
| Source | Host instance, organization, repository, ref, commit, tree, file, symbol | Immutable host IDs and snapshot context survive renames |
| System | Domain, system, component, build target, API, job, data product, resource | A component can be implemented, configured and deployed from different places |
| Delivery | Change request, review, check, build, artifact, deployment, rollout, flag, observation | Each transition has its own evidence and time |
| Governance | Policy, effective setting, exception, approval, action, receipt, audit event | Intended policy, observed configuration and verified enforcement are distinct |

**Each relationship is a claim.** Store subject, predicate, object, tenant, source object and immutable revision, evidence location, collector and version, environment, valid time, observation time, authorization dependencies, resolution state and reason. Preserve conflicting claims. A source line may prove a call exists. A gateway rule may prove conditional routing. A trace may prove one execution in one interval. These statements answer different questions.

**Identity rules.** Namespace native IDs by tenant and host instance. Preserve historical aliases, fork and mirror lineage, and reviewed mappings across migrations. Never merge accounts from email similarity. Identify symbols using MARK_1’s repository-aware scheme with snapshot-specific occurrences. A rename or split creates continuity evidence. Keep uncertain mappings reviewable. Scope packages by ecosystem, registry and resolved version, events by broker and schema, and workloads by environment, cluster and deployment identity.

**Query context.** Pin repository revisions, build profiles, inventory generation, policy version, environment, region, cohort and time window where applicable. Preserve the time a fact applied and the time RepOrbis learned it. This permits both “what was running then?” and “what did we know then?” Current access rules govern both answers.

## 4. Adaptation across companies

| Operating model | Required behavior | Frequent failure |
|---|---|---|
| Giant monorepo | Build-target graph, path-specific owners, selective recomputation, bounded fanout | Treating every edit as a change to every product |
| Many small services | Contract registry, generated SDK lineage, package identity and independent versions | Joining services by matching URL strings |
| Hybrid or acquired estate | Multiple host instances, alias history, separate identity realms and migration reconciliation | Merging unrelated organizations or double-counting mirrors |
| Release branches and customer forks | Product variants, supported releases, backports, patch equivalence and customer-specific overrides | Assuming the default branch describes production |
| Legacy and modernization | Import manifests, scheduled jobs, gateways, shared databases and manual attestations | Losing old execution paths during gradual migration [25] |
| Data and ML organizations | Dataset, job and run lineage, feature definitions, model artifacts, training and serving revisions | Missing downstream consumers that never call an API [16] |
| Mobile, firmware and distributed clients | Signed release inventory, device cohorts and support periods | Removing compatibility while older clients remain active |
| Agencies and outsourced delivery | Client partitions, expiring grants, handover records and scoped exports | Sharing internal context with the wrong client |
| Private, disconnected or regional environments | Customer-local analysis, approved model routing, signed offline imports, regional storage and restore policy | Sending derived content outside an approved boundary |
| Sparse documentation and custom frameworks | Discovery suggestions, owner review, examples, versioned extraction rules | Presenting inferred boundaries as authoritative |

### Company onboarding contract

1. Inventory approved hosts, groups, catalogs, trackers, pipelines, registries and deployment sources. Record the difference between the customer’s declared estate and the scope visible to each connector. Report unknown totals honestly.
2. Collect a representative sample including confusing names, custom layouts, a historical release, a failed change and a business-critical service. Establish expected answers with owners.
3. Produce a draft company profile with naming conventions, component boundaries, source precedence per fact, environments, labels, release definitions, approval roles, retention and allowed data routes. Preview its effects on the sample.
4. Let an administrator review mappings and conflicts. Version the profile. Allow organization, project and repository overrides within tenant policy. Local configuration cannot weaken higher-level access restrictions.
5. Run a dry import and reconcile totals, permissions and known relationships against native views. Publish coverage by component, language, relationship type and freshness.
6. Detect unknown formats, disappearing owners and changes in extraction rates. Route examples into a review queue. Convert accepted patterns into fixtures and reusable adapters. Shadow-run new versions, compare changes and support rollback.

**Example of precedence.** A catalog assigns business accountability to Payments, CODEOWNERS requests Platform review [23], and an incident schedule assigns Operations. Show all three roles. If two authoritative catalogs disagree on accountability, request resolution and block owner-dependent automation. Record corrections with scope, reviewer, reason and expiry.

### Connector capability contract

Each adapter declares supported editions and versions, immutable IDs, readable objects, effective permission checks, event coverage, reconciliation method, historical depth, rate budgets, deletion behavior, allowed mutations and verification queries. Label each capability **verified**, **partial**, **unsupported**, **stale** or **unknown** for that installation. Record test date and limits.

For a GitHub pilot investigate installation scope, rulesets, bypass actors and required checks. For GitLab test direct, inherited and invited memberships, subgroups and project transfers. For Azure DevOps test project and repository permissions, separate push and completion bypasses, and work links. For Bitbucket test overlapping project and repository restrictions. Validate self-managed editions independently. For legacy Git, Gerrit, SVN or Perforce begin with a bounded inventory and specify the missing semantics before promising parity.

## 5. Production architecture

**Suggested starting shape.** Use a modular application, durable background workers, a transactional metadata store, immutable object storage and replaceable search and graph interfaces. Benchmark representative traversals before selecting a dedicated graph database. Partition by tenant from the first pilot. Deploy separate workers for untrusted analysis. Introduce distributed services when measured workload, failure isolation or customer boundaries require them.

1. **Connect and reconcile.** Bootstrap from authoritative paginated listings. Record event deliveries durably, deduplicate and refetch current state. Reconcile periodically with independent snapshots. GitHub documents failed deliveries without automatic retry and secondary rate limits [10,11]. Preserve cursors and handle throttling per installation. Missing pages cannot authorize mass deletion.
2. **Index.** Keep MARK_1’s typed phase DAG, language providers, repository symbol registry and optional semantic adapters. Key syntax by content and tool versions. Key resolution by path, build profile, dependency versions and snapshot. Propagate effective interface changes through reverse dependencies. Validate incremental output against clean rebuilds.
3. **Publish.** Build immutable per-repository manifests with file coverage, parse failures, tool versions and checksums. Atomically publish validated generations. Derive workspace bridges from compatible snapshots. Never silently combine unrelated branch heads. Preserve the last permitted valid snapshot with a visible freshness label.
4. **Connect systems.** Extract packages, OpenAPI, GraphQL, protobuf, event contracts, deployment manifests, shared workflows, data assets and configuration references. Join these to build materials, artifact digests, runtime observations and work records. Maintain separate static, declared, observed and human-attested facts.
5. **Answer.** Resolve the user’s authorized scope before search, graph expansion and evidence assembly. Use deterministic queries for counts and callers. Use lexical search, semantic retrieval and summaries to find concepts. Give the model a small evidence set with original source excerpts. Validate citations, clarify ambiguous entities and flag missing evidence.
6. **Manage.** Maintain a durable workflow ledger. Store a proposal, target snapshot, policy decision, approver, expiry, action ID, provider receipt and verified outcome per target. Keep write authority separate from analysis. External systems remain authoritative for their own records.

**Scale model.** Measure indexed bytes, files, symbols, high-degree nodes, fanout, change rate, retained revisions, concurrent tenants and queries. Estimate daily compute from changed content plus invalidated dependents and scheduled reconciliation. Estimate storage from distinct content, versioned facts, indexes, replication and backups. Measure cost per active repository, million indexed lines, verified impact report and completed campaign. Stress one huge repo, thousands of tiny repos, shared-library fanout, a post-outage backlog and simultaneous branch switches separately. A count of repositories alone cannot predict cost.

### Trust boundary

Before connecting private systems, pass all RO-103 through RO-117 checks with synthetic data. The pilot requires fresh permission verification before retrieval and disclosure. If throttled, withhold affected results and retry in the background. Strict concealment is the default. An opaque review signal requires separate authorization to disclose that fact. [Access decisions and test gates](../../validation/mark-2/MARK_2-pilot-protocol.md#2-private-data-gate)

Use enterprise identity integration and lifecycle provisioning where supported [18]. Evaluate native permissions and product policy together. Recheck access at response time and before actions. Suppress uncertain results when authorization is stale. Restrict titles, counts, snippets, graph paths, cached answers, model prompts, report exports and logs as carefully as source. A broader service account must never expand a user’s view.

Track the sources behind each derived result so revocation can invalidate it. Use customer-approved processing locations, encryption, scoped credentials, retention and deletion workflows, restore-time tombstone replay and audited administrative access. Define explicit export limits because a downloaded copy cannot be recalled reliably. Treat repository text as untrusted input [17]. Keep model output outside the authorization path. Do not execute fetched code during ordinary ingestion. If build-assisted analysis is authorized, isolate it with resource limits, controlled network access and disposable environments.

For disconnected customers, plan local indexes and approved local inference or deterministic search. For hosted customers, document every data route, subprocess provider, region, backup and retention period. Validate deployment and compliance obligations with each customer before onboarding sensitive data.

## 6. Worked decision — retiring a payments field

**Illustrative fixture.** A payments team proposes removing amount_cents. The API, web app, mobile client, event processor, warehouse and infrastructure are maintained in different repositories. Staging has the new SDK. Production runs a canary. An older mobile release remains supported. The finance export runs monthly.

| Investigation | What the fixture proves | Decision |
|---|---|---|
| Compare the proposed diff with supported contracts | Response field removed and event serializer changed | Evaluate HTTP and event compatibility independently |
| Resolve SDK and consumer use | Web source is migrated, deployed web digest maps to an older build | Require delivery confirmation for web |
| Inspect external exposure | Older supported mobile client reads the field | Maintain a compatible response through the support window |
| Compare historical schemas | A replay job can consume older records | Test both reader directions and retained versions [14] |
| Follow data lineage | Monthly finance job reads a derived field | Assign a finance validation step, even with no recent trace |
| Inspect deployment | Canary serves only one region and cohort | Keep remaining rollout scopes pending |
| Inspect work items | Parent ticket closed and two release tasks outstanding | Show ticket state and verified rollout separately |

**Expected recommendation.** Hold removal. Add the replacement field, run both formats, migrate consumers, validate replay and the monthly export, verify deployed versions by region and obtain the required owner decisions. Retire the old field after the support window and compatibility checks pass. If a dependency remains unobservable, record an explicit risk decision by an authorized owner. Never translate incomplete coverage into zero consumers.

**Test the counterfactual.** Change only the production digest. The source-level impact stays the same while release readiness changes. Revoke the viewer’s access to finance. The response must protect hidden information and avoid certifying full coverage. Replay the original snapshot with a different provider revision. The system must explain which evidence changed.

## 7. Management workflows and limits

### Project delivery

Represent an initiative as required outcomes, scope, accountable roles, dependencies, release windows and acceptance conditions. Link native work references with explicit provenance. Treat textual mentions as proposals. For each deliverable record implementation, review, merge, build, deployment, exposure, verification and rollback independently. Allow local workflows to skip irrelevant stages with a documented rationale. A library may require publication and consumer adoption. A mobile app may require store release and cohort adoption.

Compute progress over distinct required deliverables at a pinned scope. Show verified, blocked, pending, unknown, waived and reversed totals with dates. Separate newly added scope from original commitments. Surface unresolved dependencies, bottlenecks and decision owners. Flag cycles for staged migration. Publish forecasts only with visible assumptions and historical validation. Keep private work details out of unauthorized aggregates.

### Governance and campaigns

| Capability level | Authority | Exit condition |
|---|---|---|
| Observe | Read native configuration and change history | Host parity and permission tests pass |
| Recommend | Explain gaps, propose targets and simulate effects | Owners validate impact and exceptions |
| Draft | Generate a reviewable patch or policy plan | Preview reproducible against pinned head |
| Execute with approval | Open scoped review requests or apply a permitted setting | Fresh approval, native authority, canary and recovery plan verified |
| Bounded automation | Repeat low-risk, reversible operations under explicit policy | Stop limits, audit, reconciliation and emergency pause exercised |

For a shared workflow upgrade, calculate eligible targets from pinned workflow references. Exclude mirrors and record waivers. Preview exact diffs. Run a small approved wave. Pause when checks fail, permissions change, evidence goes stale or the agreed error budget is exceeded. On timeout, reconcile host state before retrying. Track each PR until verification. An approved plan expires after relevant target or policy changes.

Cross-host changes can partially succeed. Maintain per-target state and compensating steps. A merged PR may require a revert. An incompatible data change may require forward repair. Do not promise global atomic rollback. Require separate authority for deletion, public visibility, permission changes and production operations.

### Lifecycle coverage

Support repository request, owner assignment, template selection, classification, creation, policy application, routine monitoring, transfer, migration, archival and retirement as separate workflows. For migrations capture source and destination object counts, identity mappings, issue and review metadata, protected refs, secrets references, pipeline connectivity, release provenance and lost features. Dry-run, reconcile, agree cutover, preserve recovery options and verify downstream links before retiring the original.

## 8. Release gates and evaluation

The scenario register groups cases by the function responsible for validation. Every row starts as Proposed. Convert each into a fixture with inputs, expected facts, prohibited outputs, permissions, revisions and recovery checks. Track execution evidence by adapter version and environment. A passing test applies only to its tested scope.

| Cases | Required before |
|---|---|
| RO-001–014 and RO-015–030 | Trusted inventory and snapshot refresh for the supported repository types |
| RO-031–046 and RO-047–064 | Claims about supported language, build and contract relationships |
| RO-065–077 | Environment-specific production or incident claims |
| RO-078–089 | Project status and portfolio reporting |
| RO-090–102 | Governance or mutation capabilities, with per-operation approval tests |
| RO-103–117 | Exposure to private customer data for every enabled surface |
| RO-118–130 | Production service sign-off for the declared load and failure envelope |

### How to prove quality

- **Ground truth.** Curate confusing positive and negative examples. Include an unrelated service with the same route, an old client, a shared schema with no runtime route, conflicting owners and a missed event. Get two reviewers to resolve disputed labels. Keep an unseen company or team as a generalization test.
- **Technical accuracy.** Measure confirmed-edge precision, recall of known resolvable edges, abstention rate, errors on ambiguous cases, full-path precision and missed critical consumers by integration type. A resolver that abstains on everything fails coverage. Track false certainty separately.
- **Delivery accuracy.** Compare reported releases with verified deployment records and owner review. Track false completion, false blockers, incorrect owner attribution and delays between an actual rollback and corrected status.
- **Fair baseline.** Compare the current workflow, a read-only connected agent and RepOrbis on matched decisions. Run source-search and single-repository ablations once available. See the protocol for task selection and timing.

- **Operations.** Record p50, p95 and p99 for query, queue delay, refresh and revocation propagation. Test recovery time and data loss against customer-approved objectives. Measure provider quota consumption, storage growth, index cost and cost per useful decision.
- **Release blockers.** Any reproduced unauthorized disclosure, cross-tenant result, unauthorized mutation, silent version mixing, false verified release in a critical fixture or duplicate side effect blocks the affected capability until corrected and retested. Passing a finite suite cannot prove universal safety.
- **Proposed gates.** Require at least 95% precision and 95% recall, zero missed critical consumers, zero false certainty on ambiguous cases and at least 30% faster median correct completion without lowering task success. Minimum samples, recovery, release accuracy and model criteria are binding for this proposal. [Scoring rules](../../validation/mark-2/MARK_2-pilot-protocol.md#3-measurable-acceptance-tests)

- **Monitoring.** Alert on abnormal inventory loss, rising unresolved rates, stale ACLs, bridge churn, queue starvation, repeated retries and model cost spikes. Assign an owner and recovery procedure to each alert. Run restore and connector-outage drills before expanding scope.

### First pilot acceptance questions

1. Which repositories, components and release lines belong to this product, and what is outside coverage?
2. Which exact implementation handles this request in a specified region and revision?
3. Which callers use this symbol when a duplicate exists in another package?
4. Which clients would break if this response field disappeared? Which ones are deployed?
5. Which service consumes this event after replay and which schema versions matter?
6. Which tests exercise the affected path, and which are merely candidates?
7. Who owns operation, code review and business acceptance of each affected component?
8. What remains outstanding for this initiative after the parent ticket closes?
9. What changed between the known-good release and the incident window?
10. Which consumers depend on a shared workflow or package, including indirect users?
11. What happens when an administrator removes a repository or revokes access mid-query?
12. Can the same answer be reproduced after a branch switch, deployment rollback or missed webhook?

## 9. Roadmap and investment decisions

Sequence by demonstrated capability. Timing depends on the team, stack and available partners.

| Stage | Deliverable | Evidence required to expand |
|---|---|---|
| A • Discovery and trust foundation | Name a pilot, inventory connectors, define company profile, permissions, data routes, fixtures and baseline | Owners validate scope, sample questions and access boundaries |
| B • Reliable single-repo intelligence | Build M1–M3, evaluate M4, isolate snapshots and expose failures | Duplicate-name and import fixtures pass, citations reproduce, revocation works |
| C • Read-only cross-repo decision | Two or more services, one contract type, one deployment source, ownership, impact and evidence report | Demonstrate true and false matches, version skew and unknowns on real changes |
| D • Project and release coordination | Tracker integration, build provenance, release status, exceptions and blocker views | Replay closed, incomplete and reversed releases accurately |
| E • Portability and enterprise operations | A second host or company layout, event or data bridge, observability, recovery and approved hosting model | New customer onboarded through profile or adapter without a separate core fork |
| F • Governed action | Policy comparison, dry runs, scoped PR campaign, approval and reconciliation | Interrupted run resumes safely, drift blocks stale plans, recovery tested |
| G • Wider platform | Connector SDK, industry-specific profiles, lifecycle management, additional deployment models and delegated administration | Each extension has conformance tests, maintenance ownership and measured demand |

Carry MARK_1 retrieval, evaluation, versioning and access controls through every stage. Bring one narrow bridge forward to test the primary product hypothesis. Keep the broader M8 bridge and M9 operational ambitions.

**First four weeks.** Week 1 uses customer self-assessment and synthetic examples for readiness and threat modeling. Week 2 builds the minimum evidence path on synthetic inputs and runs the privacy gate. Week 3 allows a bounded private import only after all checks and approvals pass. Otherwise continue on synthetic data. Week 4 replays a change and measures feasibility. Extend validation if the required samples are unavailable. [Weekly plan](../../validation/mark-2/MARK_2-pilot-protocol.md#5-schedule-and-budget)

**Build and integrate.** Own the identity mappings, evidence model, time-aware workspace graph, policy interpretation, change decisions, evaluation suite and user experience. Integrate existing Git hosting, identity, ticketing, CI/CD, observability, language tooling and transformation engines where they meet requirements. Reassess dependencies for licensing, version support, isolation and operating cost before adopting them.

**Decisions still open.** First company and authorized sample, host edition, language, highest-cost recurring decision, trusted owner source, proof of deployment, deployment model, data location, budget, latency and recovery targets. MARK_1 leaves the database, reranker and semantic tooling open. Choose them against measured pilot needs.

**Stop or adjust investment** if users cannot verify evidence, permissions cannot be enforced, valid links require ongoing manual reconstruction, or a second company requires a fork of the core. Narrow support claims to the demonstrated capability and investigate the failure before increasing automation.

## 10. Research sources

The [claim audit](../../validation/mark-2/MARK_2-pilot-protocol.md#6-source-audit) maps the original 25 sources to their supported scope. Sources 26 through 32 add competitors, authorization, provenance and model evaluation.

Primary documentation reviewed for this plan. Provider behavior varies by product version, edition and configuration. Confirm against the pilot installation. This is a documentation review, not a source audit, benchmark or production certification.

1. [GitNexus/ARCHITECTURE.md at main · abhigyanpatwari/GitNexus · GitHub](https://github.com/abhigyanpatwari/GitNexus/blob/main/ARCHITECTURE.md)
2. [System Model | Backstage Software Catalog and Developer Platform](https://backstage.io/docs/features/software-catalog/system-model/)
3. [Link work items to objects - Azure Boards | Microsoft Learn](https://learn.microsoft.com/en-us/azure/devops/boards/backlogs/add-link)
4. [Manage batch changes](https://sourcegraph.com/docs/batch-changes/manage-batch-changes)
5. [Managing custom properties for repositories in your enterprise - GitHub Enterprise Cloud Docs](https://docs.github.com/en/enterprise-cloud%40latest/admin/managing-accounts-and-repositories/managing-repositories-in-your-enterprise/managing-custom-properties-for-repositories-in-your-enterprise)
6. [Projects members API | GitLab Docs](https://docs.gitlab.com/api/project_members/)
7. [Set and manage branch policies - Azure Repos | Microsoft Learn](https://learn.microsoft.com/en-us/azure/devops/repos/git/branch-policies)
8. [Configure a project's branch restrictions | Bitbucket Cloud | Atlassian Support](https://support.atlassian.com/bitbucket-cloud/docs/configure-a-projects-branch-restrictions/)
9. [Compliance frameworks | GitLab Docs](https://docs.gitlab.com/user/compliance/compliance_frameworks/)
10. [Redelivering webhooks - GitHub Docs](https://docs.github.com/en/webhooks/testing-and-troubleshooting-webhooks/redelivering-webhooks)
11. [Rate limits for GitHub Apps - GitHub Docs](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/rate-limits-for-github-apps)
12. [Images | Kubernetes](https://kubernetes.io/docs/concepts/containers/images/)
13. [SLSA • Build: Provenance](https://slsa.dev/spec/v1.2/build-provenance)
14. [Schema Evolution and Compatibility for Schema Registry on Confluent Platform | Confluent Documentation](https://docs.confluent.io/platform/8.2/schema-registry/fundamentals/schema-evolution.html)
15. [Evaluation Context | OpenFeature](https://openfeature.dev/specification/sections/evaluation-context/)
16. [Job Facets | OpenLineage](https://openlineage.io/docs/spec/facets/job-facets/)
17. [LLM01:2026 Prompt Injection - OWASP Gen AI Security Project](https://genai.owasp.org/llm2026/llm012026-prompt-injection/)
18. [Provisioning accounts for Enterprise Managed Users - GitHub Enterprise Cloud Docs](https://docs.github.com/en/enterprise-cloud%40latest/admin/managing-iam/provisioning-user-accounts-with-scim)
19. [Configuration Options - Mend Renovate CLI Docs](https://docs.renovatebot.com/configuration-options/)
20. [OpenRewrite by Moderne | Large Scale Automated Refactoring | OpenRewrite Docs](https://docs.openrewrite.org/)
21. [Google Cloud's approach to change  |  Get started  |  Google Cloud Documentation](https://docs.cloud.google.com/docs/cloud-approach-to-change)
22. [HPA - Argo Rollouts - Kubernetes Progressive Delivery Controller](https://argo-rollouts.readthedocs.io/en/stable/features/hpa-support/)
23. [About code owners - GitHub Docs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners)
24. [Using GitHub Code Search - GitHub Docs](https://docs.github.com/en/search-github/github-code-search/using-github-code-search)
25. [Strangler fig pattern - AWS Prescriptive Guidance](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/strangler-fig.html)

26. [GitHub Copilot and MCP](https://docs.github.com/en/copilot/concepts/customizations/mcp)
27. [Pact Broker deployment compatibility](https://docs.pact.io/pact_broker/can_i_deploy)
28. [Datadog inferred services](https://docs.datadoghq.com/tracing/services/inferred_services/)
29. [GitHub REST rate limits and retries](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)
30. [GitHub App user token permissions](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app)
31. [GitHub artifact attestation verification](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations)
32. [OpenAI evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices/)
