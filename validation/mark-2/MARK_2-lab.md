# MARK_2 | Reproduction and evidence record

19 December 2026 • [Engineering report](../../docs/mark-2/MARK_2-investigation.md) • [Upstream revision](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/package.json)

## 1. Selected upstream tests

Windows, Node 22.19.0, npm 11.11.1, GitNexus 1.6.12. Counts use the final rerun of 18 unit files, a separate publication rerun and the integration suite. Earlier setup attempts are excluded. Selection emphasized scheduling, semantic ambiguity, incremental invalidation, publication, matching, truncation and ranked retrieval. It is a purposive sample. Extrapolating a project-wide pass rate from it would be misleading.

| Test source | Passed | Failed | Skipped |
|---|---:|---:|---:|
| [unit/hybrid-search](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/test/unit/hybrid-search.test.ts) | 23 | 0 | 0 |
| [unit/incremental-escalation-gate](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/test/unit/incremental-escalation-gate.test.ts) | 6 | 0 | 0 |
| [unit/incremental-resolution-groups](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/test/unit/incremental-resolution-groups.test.ts) | 60 | 6 | 0 |
| [unit/incremental-shadow-candidates](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/test/unit/incremental-shadow-candidates.test.ts) | 8 | 0 | 0 |
| [unit/parse-cache-identity](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/test/unit/parse-cache-identity.test.ts) | 34 | 0 | 2 |
| [unit/pipeline-runner](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/test/unit/pipeline-runner.test.ts) | 24 | 0 | 0 |
| [unit/group/cross-impact-fanout-cap](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/test/unit/group/cross-impact-fanout-cap.test.ts) | 13 | 0 | 0 |
| [unit/group/cross-impact-incomplete-bridge](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/test/unit/group/cross-impact-incomplete-bridge.test.ts) | 19 | 0 | 0 |
| [unit/group/cross-impact](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/test/unit/group/cross-impact.test.ts) | 26 | 0 | 0 |
| [unit/group/cross-trace-incomplete-bridge](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/test/unit/group/cross-trace-incomplete-bridge.test.ts) | 8 | 0 | 0 |
| [unit/group/cross-trace](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/test/unit/group/cross-trace.test.ts) | 5 | 0 | 15 |
| [unit/group/matching](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/test/unit/group/matching.test.ts) | 64 | 0 | 0 |
| [unit/group/sync-exact-only](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/test/unit/group/sync-exact-only.test.ts) | 2 | 0 | 0 |
| [unit/group/sync-partial-extraction](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/test/unit/group/sync-partial-extraction.test.ts) | 12 | 0 | 0 |
| [unit/mcp/multi-repo-query](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/test/unit/mcp/multi-repo-query.test.ts) | 29 | 0 | 0 |
| [unit/scope-resolution/overload-narrowing](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/test/unit/scope-resolution/overload-narrowing.test.ts) | 48 | 0 | 0 |
| [unit/scope-resolution/resolve-ambiguous-inheritance-base](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/test/unit/scope-resolution/resolve-ambiguous-inheritance-base.test.ts) | 6 | 0 | 0 |
| [unit/scope-resolution/unresolved-overloads](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/test/unit/scope-resolution/unresolved-overloads.test.ts) | 26 | 0 | 0 |
| [unit/analysis-publication](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/test/unit/analysis-publication.test.ts) | 33 | 18 | 0 |
| [integration/group/cross-trace-e2e](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/test/integration/group/cross-trace-e2e.test.ts) | 0 | 0 | 3 |
| **Total** | **446** | **24** | **20** |

All 24 failed assertions or setup paths included Windows EPERM for a link operation. Six were resolution-group cases and 18 involved publication. Several tests expected a later validation failure but encountered denied link creation first. These results leave correctness on a link-capable system open. The [integration suite](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/test/integration/group/cross-trace-e2e.test.ts#L42) skips Windows because it closes and reopens LadybugDB files. It seeds database facts. Our separate CLI exercise starts with TypeScript files and uses separate processes.

**Setup deviations.** A long Windows path interrupted the first checkout. A fresh shorter checkout succeeded. npm ci could not create the local gitnexus-shared symlink. In the disposable checkout I temporarily omitted that local dependency from the install metadata, installed the remaining locked packages with lifecycle scripts disabled, compiled the shared package and placed a physical copy in node_modules. I restored the package manifests, copied the installed Windows LadybugDB binary into its expected location, emitted the CLI with TypeScript --noCheck and copied the shared dist into dist/_shared. The src and test trees had no tracked edits. This checks behavior on a locally assembled build, without certifying the stock installer or type checking. Some development dependencies warned about Node engine requirements.

For a standard reproduction use a clean compatible runner with link support, the pinned commit and its own build instructions. Use a separate GITNEXUS_HOME and disposable fixture directories. Run Vitest from gitnexus with the paths in the table. For the first 18 files the command was:

```text
node node_modules/vitest/vitest.mjs run --maxWorkers=2 --reporter=json --outputFile=../rerun.json test/unit/pipeline-runner.test.ts test/unit/group/matching.test.ts test/unit/group/cross-trace.test.ts test/unit/group/cross-trace-incomplete-bridge.test.ts test/unit/group/cross-impact.test.ts test/unit/group/cross-impact-fanout-cap.test.ts test/unit/group/cross-impact-incomplete-bridge.test.ts test/unit/group/sync-exact-only.test.ts test/unit/group/sync-partial-extraction.test.ts test/unit/hybrid-search.test.ts test/unit/mcp/multi-repo-query.test.ts test/unit/incremental-escalation-gate.test.ts test/unit/incremental-resolution-groups.test.ts test/unit/incremental-shadow-candidates.test.ts test/unit/scope-resolution/overload-narrowing.test.ts test/unit/scope-resolution/unresolved-overloads.test.ts test/unit/scope-resolution/resolve-ambiguous-inheritance-base.test.ts test/unit/parse-cache-identity.test.ts
```

Run the same command separately against test/unit/analysis-publication.test.ts and test/integration/group/cross-trace-e2e.test.ts with distinct outputs. Recheck each skipped case on Linux. Preserve raw diagnostics on the test host and redact local paths before sharing.

## 2. Controlled probes against the source modules

The following 18 inputs ran independently of Vitest. All expected outcomes matched. They characterize the pinned implementation and deliberately include an ambiguous result. These are isolated function calls, without an API server or live requests. From the gitnexus directory use Node 22.19 with --experimental-strip-types --input-type=module on standard input.

```js
import {runExactMatch} from './src/core/group/matching.ts';
import assert from 'node:assert/strict';
const build = (repo,role,contractId='http::GET::/payments',service=undefined) =>
  ({repo,role,contractId,service,type:'http',symbolUid:repo+'-'+role,symbolRef:repo,meta:{source:'http'},confidence:0.6});
const client=build('web','consumer');
const api=build('api','provider');
const cases=[
 ['manifest selects api',[{...client,meta:{source:'manifest',providerRepo:'api'}},api,build('legacy','provider')],1],
 ['unique',[client,api],1],
 ['collision',[client,api,build('legacy','provider')],2],
 ['method mismatch',[client,build('api','provider','http::POST::/payments')],0],
 ['normalized',[client,build('api','provider','http::get::/payments/')],1],
 ['same repo',[client,build('web','provider')],0],
 ['split monorepo',[build('mono','consumer',undefined,'web'),build('mono','provider',undefined,'api')],1],
 ['missing provider',[client],0]
];
for(const [label,contracts,count] of cases){
 const {matched,unmatched}=runExactMatch(contracts);
 console.log(label,matched.map(x=>[x.to.repo,x.confidence]),unmatched.length);
 assert.equal(matched.length,count);
}
import {crossRepoCompleteness} from './src/core/group/completeness.ts';
import {shouldEscalateIncrementalWrite} from './src/core/incremental/escalation-gate.ts';
const completeness=[
 [{},undefined],
 [{missingRepos:['lost']},'incomplete-sync'],
 [{unreadableRepos:['lost'],suppressedMatchStages:['wildcard']},'incomplete-sync'],
 [{suppressedMatchStages:['wildcard']},'suppressed-stage'],
 [{provenanceUnknown:true},'incomplete-sync'],
 [{missingRepos:['outside']},undefined]
];
for(const [input,reason] of completeness){
 const result=crossRepoCompleteness({inScope:r=>r!=='outside',...input});
 console.log(input,result);
 assert.equal(result.truncationReason,reason);
 assert.equal(result.truncated,Boolean(reason));
}
for(const [deletes,writes,total,expected] of [[49,90,100,false],[50,50,100,false],[50,51,100,true],[60,120,100,true]]){
 const actual=shouldEscalateIncrementalWrite(deletes,writes,total);
 console.log(deletes,writes,total,actual);
 assert.equal(actual,expected);
}
```

| Probe | Observation |
|---|---|
| Manifest pins api among two providers | One link to api, legacy remains unmatched |
| Unique provider | One exact link to api |
| Two independent providers | Two exact links, both 1.0, no unmatched records |
| Different method | No link, two unmatched records |
| Lowercase method with trailing slash | One normalized link |
| Same repository without different service labels | No link |
| Two services in the same monorepo | One link |
| Missing provider | No link, one unmatched consumer |
| Six completeness inputs | Missing, unreadable and unknown provenance return incomplete-sync. Suppressed stage alone returns suppressed-stage. Clean and out-of-scope-only inputs remain untruncated. |
| Four write escalation inputs | 49/90/100 and 50/50/100 stay incremental at this gate. 50/51/100 and 60/120/100 trigger escalation. |

## 3. Source-to-index fixture

Create two separate Git repositories and commit the following files. The fixture is analyzed statically. It calls no real payment service.

**shop-web/checkout.ts**

```ts
import { pay } from './api';
export async function checkout() { return pay(); }
```

**shop-web/api.ts**

```ts
export async function pay() { return fetch('/payments', { method: 'POST' }); }
```

**shop-api/server.ts**

```ts
import express from 'express';
import { charge } from './billing';
const app = express();
app.post('/payments', function createPayment(req, res) { res.json(charge()); });
```

**shop-api/billing.ts**

```ts
export function charge() { return { ok: true }; }
```

The initial parse worker failed its startup timeout. Raising GITNEXUS_WORKER_READY_TIMEOUT_MS to 90000 and providing the shared build directory enabled the subsequent runs. The direct ingestion call below skips derived graph phases. The separate CLI run includes them.

```js
import {runPipelineFromRepo} from './dist/core/ingestion/pipeline.js';
import path from 'node:path';
for(const repo of ['shop-web','shop-api']){
 const {graph}=await runPipelineFromRepo(path.resolve('..',repo),()=>{},{workers:1,skipDerivedGraphPhases:true,streamGraphEmit:false});
 console.log(repo,graph.nodes.map(n=>n.id),graph.relationships.filter(e=>['CALLS','IMPORTS','HANDLES_ROUTE','FETCHES'].includes(e.type)).map(e=>[e.type,e.sourceId,e.targetId]));
}
```

Place both repos beside the gitnexus package. Set the same isolated GITNEXUS_HOME across commands. In the following examples gitnexus denotes node dist/cli/index.js.

```text
gitnexus analyze ../shop-web --workers 1 --skip-fts --skip-skills --skip-agents-md --no-share --force
gitnexus analyze ../shop-api --workers 1 --skip-fts --skip-skills --skip-agents-md --no-share --force
gitnexus group create pilot
gitnexus group add pilot web shop-web
gitnexus group add pilot api shop-api
gitnexus group sync pilot --json
gitnexus group contracts pilot --json
gitnexus trace checkout charge --repo @pilot
gitnexus group impact pilot --repo api --target charge --cross-depth 3 --json
```

| Repository | Files | Published nodes | Edges | Clusters | Flows | CLI reported time |
|---|---:|---:|---:|---:|---:|---:|
| shop-web | 2 | 5 | 6 | 1 | 0 | 23.5 s |
| shop-api | 2 | 8 | 10 | 1 | 0 | 27.6 s |

Both CLI runs completed. Direct graph inspection showed checkout calling pay and createPayment calling charge, both module imports and handler ownership of POST /payments. Both ingestion logs recorded one unverified edge with collapsedIdentity and zero checked sites. The timing is the CLI’s own display on tiny inputs with startup overhead. Full-text indexing was disabled. No embedding or generated-answer quality was measured.

The web commit was 491b48a47a3430e5deba1b404c37109f0458e396 and the API commit was a817f943f22e4b0ad30cba142a63303d416e93aa. Group sync wrote one exact link from pay to createPayment and recorded both commits. Trace returned status ok with three graph hops and one contract crossing. Reverse impact reported one cross-repository hit, local LOW, group HIGH and a warning that requested cross depth 3 became 1 despite truncated=false. Regenerating commits with different timestamps produces different IDs.

## 4. Phase dependency inventory

Source declarations at the pinned revision in registration order. Follow each link to see the dependency array. Runtime ordering follows dependencies. Graph and derived graph are enabled by default. skipGraphPhases excludes both sets. skipDerivedGraphPhases excludes the final pair. PDG adds the two optional summaries.

| Stage | Declared dependencies | Mode |
|---|---|---|
| [scan](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/scan.ts#L126) | None | Default |
| [structure](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/structure.ts#L33) | scan | Default |
| [springConfig](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/spring-config.ts#L512) | structure | Default |
| [markdown](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/markdown.ts#L28) | structure | Default |
| [cobol](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/cobol.ts#L26) | structure | Default |
| [parse](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/parse.ts#L125) | structure, markdown, cobol | Default |
| [routes](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/routes.ts#L413) | parse | Default |
| [tools](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/tools.ts#L33) | parse | Default |
| [orm](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/orm.ts#L26) | parse | Default |
| [templateLinks](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/template-links.ts#L126) | structure, parse | Default |
| [crossFile](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/cross-file.ts#L46) | parse, routes, tools, orm | Default |
| [scopeResolution](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/scope-resolution/pipeline/phase.ts#L176) | parse, crossFile, structure | Default |
| [springAutoConfiguration](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/spring-auto-configuration.ts#L236) | structure, scopeResolution | Default |
| [springAop](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/spring-aop.ts#L342) | scopeResolution | Default |
| [springDestinations](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/spring-destinations.ts#L508) | parse, scopeResolution, springConfig | Default |
| [pruneLocalSymbols](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/prune-local-symbols.ts#L20) | scopeResolution | Default |
| [taintSummaries](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/taint-summaries.ts#L52) | scopeResolution, pruneLocalSymbols | Opt-in PDG |
| [callSummaries](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/call-summaries.ts#L39) | scopeResolution, pruneLocalSymbols | Opt-in PDG |
| [mro](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/mro.ts#L28) | crossFile, scopeResolution, pruneLocalSymbols, structure | Graph |
| [springAopInheritance](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/spring-aop.ts#L509) | springAop, mro | Graph |
| [symfonyConfig](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/languages/php/symfony-config.ts#L617) | parse | Graph |
| [di](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/di.ts#L136) | mro | Graph |
| [communities](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/communities.ts#L24) | mro, pruneLocalSymbols, structure | Derived graph |
| [processes](https://github.com/abhigyanpatwari/GitNexus/blob/1f8f5570c87ac680d7a39a6b7a24d135a55361da/gitnexus/src/core/ingestion/pipeline-phases/processes.ts#L49) | communities, routes, tools, springAutoConfiguration, pruneLocalSymbols, structure, parse | Derived graph |

## 5. What remains unverified

Repeat on a supported Linux build with link-capable storage and full native installation. Add real provider-specific fixtures, grouped service calls with conflicting destinations, a real trace source, clean versus incremental equivalence, live authorization changes and query evaluation with full-text and semantic indexes enabled. The pilot has no deployed workload, telemetry, database instance behind charge, customer data or identity provider.
