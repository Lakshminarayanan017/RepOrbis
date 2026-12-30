# RepOrbis

RepOrbis is a multi-repository engineering intelligence and management project. Start with the [enterprise plan](docs/overview/RepOrbis-enterprise-plan.md) for the product goals and the [MARK_2 findings](docs/mark-2/MARK_2-deep-research.md) for the technical decisions under consideration.

## Project guide

| Stage | Purpose | Documents and evidence |
|---|---|---|
| Project-wide | Product scope and design direction | [Project notes and UI preferences](docs/overview/project_view.md) · [Enterprise plan](docs/overview/RepOrbis-enterprise-plan.md) · [Scenario register](validation/RepOrbis-scenarios.csv) |
| MARK_1 | Foundational specification | [Multi-repository code intelligence and RAG](docs/mark-1/MARK_1_Multi_Repository_Code_Intelligence_RAG.pdf) |
| MARK_2 | GitNexus investigation | [Source review](docs/mark-2/MARK_2-investigation.md) · [Lab record](validation/mark-2/MARK_2-lab.md) |
| MARK_2 | Independent research | [Findings](docs/mark-2/MARK_2-deep-research.md) · [Experiments and reproduction guide](research/mark-2/README.md) · [Measurements](validation/mark-2/results.json) |
| MARK_2 | Pilot readiness | [Acceptance criteria and privacy gates](validation/mark-2/MARK_2-pilot-protocol.md) |

## MARK_3 architecture

Start with the [system architecture](docs/mark-3/architecture.md) and [technical design](docs/mark-3/internals.md). The [interface specification](docs/mark-3/interface.md) follows one service owner investigating a proposed API change.

- [OpenAPI contract](docs/mark-3/openapi.yaml) and [reference database schema](docs/mark-3/reference.sql)
- [Synthetic example](validation/mark-3/example.json) and [validation results](validation/mark-3/README.md)
- [Delivery sequence and decision gates](docs/mark-3/delivery.md)

## MARK_4 engineering plan

- [Delivery, staffing and decision gates](docs/mark-4/implementation-plan.md) and [task backlog](docs/mark-4/backlog.csv)
- [First build specification](docs/mark-4/first-build.md) and [fixture checks and acceptance procedure](validation/mark-4/README.md)

## MARK_6A repository ingestion

**Phase 1 remains open.** See the [latest acceptance review](validation/mark-6/phase-1-status-20261230.md) and [concurrent validation guide](research/mark-6/phase-1-validation.md).

[Hosted token revocation and sequential cross-runner recovery](validation/mark-6/recovery-20261230.md) both passed. Repeat the local recovery drill with `npm run verify:handoff`. Prepare the separate [GitHub permission lab](research/mark-6/permission-lab.md) with `npm run prepare:permission-lab`. The lab passed [two hosted runs](validation/mark-6/permission-lab-hosted-20261230.md) after [local simulation](validation/mark-6/permission-lab-20261230.md). Run `npm run verify:controls` for [synthetic permissions and worker recovery](docs/mark-6/controlled-replay.md). The [scenario review](validation/mark-6/controls-20261230.md) records the measured coverage and remaining private access checks. The [30 December review](validation/mark-6/review-20261230.md) covers public verification and the workspace access fix. See the [previous review](validation/mark-6/phase-1-review.md) for load and recovery evidence. MARK_6B has not started.

- The [Docker Desktop test](validation/mark-6/isolation-2026-12-30T08-47-59-193Z.json) passed on the pinned fixture. The [live GitHub and GitLab checks](validation/mark-6/live-2026-12-30T08-53-07-855Z.json) also passed. The [Microsoft TypeScript inventory](validation/mark-6/typescript-2026-12-30T08-56-31-572Z.json) matched Git across both revisions. Repeat the provider checks with `npm.cmd run verify:live` and the large repository comparison with `npm.cmd run verify:large`.
- With Docker Desktop running Linux containers and the local Node 22.19.0 Bookworm image installed, run `npm.cmd run verify:docker` to [check isolation](docs/mark-6/verification.md).
- See [nested modules, GitLab LFS and hosted verification](docs/mark-6/verification.md) for the latest options and manual GitHub Actions workflow.
- Run `npm.cmd run --silent inventory -- project=.` or open **Files → Project roots** after public GitHub analysis. The [inventory guide](docs/mark-6/phase-1.md) covers pins, exclusions and recovery.
- See [GitLab inventory and optional container execution](docs/mark-6/providers.md) and [local submodule and LFS options](docs/mark-6/local-objects.md).
- Review [large inventory tests](validation/mark-6/scale.md), [local object validation](validation/mark-6/local-objects.md) and [initial ingestion evidence](validation/mark-6/ingestion.md).

## MARK_5 local implementation

**MARK_5.19C through MARK_5.22** add [Go and C# tracing, breaking-change review, incremental public GitHub sync and evidence-grounded questions](docs/mark-5/pre-mark-6.md). In **Workspace**, choose **Breaking changes**, **Sync latest** or **Ask RepOrbis**. The [local example](http://127.0.0.1:4317/account#workspace-example) supports previews and questions. [Validation through 5.22](validation/mark-5/pre-mark-6.md) records 96 passing tests and 12 offline browser suites. Live GitHub access remains unverified.

**MARK_5.19B** adds [Java and Spring HTTP tracing](docs/mark-5/java.md). With JDK 17 available, inspect a Java file in **Files** or follow a request through **Workspace → Services**. [JDK benchmark and browser checks](validation/mark-5/java.md)

**MARK_5.19A** adds [Python source analysis and cross-language HTTP tracing](docs/mark-5/python.md). With Python 3.10 available, inspect a Python file under **Files**, select **HTTP routes** in **Code graph**, or trace calls through **Workspace → Services**. [Real source checks and browser evidence](validation/mark-5/python.md)

**MARK_5.18** adds [Kafka and RabbitMQ message tracing](docs/mark-5/events.md). Choose **Workspace → Services → Events** or [open the local event example](http://127.0.0.1:4317/account#events-example). [Validation results](validation/mark-5/events.md)

**MARK_5.17** adds [Prisma models and access sites](docs/mark-5/models.md). Open **Workspace → Services → Data models** or choose **Data models** in the [local shop example](http://127.0.0.1:4317/account#services-example). [Tracing accuracy, coverage and validation](validation/mark-5/models.md)

**MARK_5.16 tracing accuracy** expands CommonJS resolution and adds a [public package benchmark](validation/mark-5/public-flow.md). On the held-out files, six of seven cross-package calls and two of three paths matched. Live repository ingestion remains unverified for this run.

**MARK_5.16** adds [cross-repository request flows](docs/mark-5/flow.md). Choose **Workspace → Services → Request flows** or [trace the shop example](http://127.0.0.1:4317/account#flow-example). [Validation and reproduction](validation/mark-5/flow.md)

**MARK_5.15** adds [API services and source evidence](docs/mark-5/services.md). Choose **Services** in the workspace or [open the four-repository example](http://127.0.0.1:4317/account#services-example). [Validation results and offline browser checks](validation/mark-5/services.md)

**MARK_5.14** adds a [zoomable network overview and HTTP candidates](docs/mark-5/network.md). [Open the local network example](http://127.0.0.1:4317/account#network-example) or choose **Workspace** and **Network overview** after a scan. [Browser and benchmark results](validation/mark-5/network.md)

**MARK_5.13** adds [workspace impact tracing and npm lockfile checks](docs/mark-5/workspace.md). [Explore four synthetic repositories locally](http://127.0.0.1:4317/account#workspace-example) or select **Workspace** in a public repository graph. [Verification](validation/mark-5/workspace.md)

**MARK_5.12** adds [version checks and cross-repository function candidates](docs/mark-5/package-calls.md). In **Code graph**, expand **Cross-repository evidence** and choose **Check exported calls** for a compatible provider. [Verification](validation/mark-5/package-calls.md)

**MARK_5.11** adds [incoming dependency paths](docs/mark-5/source-impact.md). In **Code graph**, select a file or function and choose **Trace impact** to inspect direct and indirect dependents. [Verification](validation/mark-5/source-impact.md)

**MARK_5.10** adds [folder layout, zoom and call resolution](docs/mark-5/folders.md). Open **Code graph** and choose a folder in **Graph layout**. [Verification](validation/mark-5/folders.md)

**MARK_5.9** adds [Express route candidates and cross-repository source evidence](docs/mark-5/source-links.md). In **Code graph**, open **Cross-repository evidence** to trace a package reference to both pinned manifests. [Verification](validation/mark-5/source-links.md)

**MARK_5.8** adds [callback extraction, CommonJS candidates and file grouping](docs/mark-5/callbacks.md). Open **Unresolved calls** for reason counts and pinned examples. [Verification](validation/mark-5/callbacks.md)

**MARK_5.7** adds [public graph reuse](docs/mark-5/graph-reuse.md), relationship filters and static method resolution. The local server saves graph metadata, verifies GitHub access before reuse and scans up to 192 JS/TS files per repository. [Validation](validation/mark-5/graph-reuse.md)

**MARK_5.6** adds the [interactive code graph](docs/mark-5/code-map.md) for one public repository per scan. Open **Code graph** after analysis to explore declarations, relative imports and direct calls. [Tests and preview](validation/mark-5/code-map.md)

**MARK_5.5** adds [public file discovery](docs/mark-5/discovery.md) to the graph. Select **Files** to search the pinned tree and inspect individual JavaScript and TypeScript files. [Verification](validation/mark-5/discovery.md)

**MARK_5.4** opens an interactive [repository graph](docs/mark-5/graph.md) after public analysis on [Account](http://127.0.0.1:4317/account). Explore possible consumers and inspect pinned manifests. See [graph checks and preview](validation/mark-5/graph.md).

**MARK_5.3B** adds installation-free public GitHub discovery and anonymous URL analysis. Open [Account](http://127.0.0.1:4317/account) after restarting. See [usage and setup](docs/mark-5/accounts.md) and [verification status](validation/mark-5/accounts.md).

MARK_5.2 adds [local Git onboarding](docs/mark-5/local-repositories.md) and offline impact reports for small, trusted TypeScript repositories. Try `npm.cmd run scan:example` or open the [example report](validation/mark-5/local-impact-20261220.html). See the [local scan tests](validation/mark-5/local-repositories.md) and [recovery checks](validation/mark-5/recovery.md). Customer data and deployment verification remain outside this build.

For the separate synthetic web demo, run `npm start` from this directory with dependencies installed and open [RepOrbis](http://127.0.0.1:4317) when the server reports ready. See the [setup and implementation notes](docs/mark-5/README.md) and [test results](validation/mark-5/README.md).

See [AGENTS.md](AGENTS.md) for the folder conventions and checks to run after changes.
