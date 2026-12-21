# MARK_5.19C through MARK_5.22

The [Java stage](java.md) introduced Spring tracing. The remaining MARK_5 work extends the public workspace in four areas. [Validation and limitations](../../validation/mark-5/pre-mark-6.md) cover the local release. Enterprise rollout and private repository approval remain separate decisions.

## Start a review

Run `npm.cmd start` from the root with dependencies installed. Open [Account](http://127.0.0.1:4317/account), analyze public GitHub URLs, open the repository graph, select **Workspace** and choose **Build workspace graph**. Use the [offline workspace example](http://127.0.0.1:4317/account#workspace-example) for a rehearsal without GitHub access. The example offers removal previews and local questions. Revision sync requires a public workspace.

## MARK_5.19C and D · Go and C#

**Files** shows declarations and imports. **Code graph** shows relationships. **Workspace → Services → Request flows** can follow a client request to a matching literal route and handler. These are static candidates. Check the linked revision and line before drawing conclusions.

| Source | Worker | What it can link | Important boundaries |
|---|---|---|---|
| Go | [Token scanner](../../apps/worker/go.mjs) in a bounded Node worker | Same directory and package, named functions, calls through the current method receiver, method-qualified net/http HandleFunc patterns and local ServeMux registrations | No Go toolchain needed. This is a lexical subset. It cannot type-check, choose build tags or resolve imports between packages. Anonymous functions, variadic calls and complex shadows can cause gaps. |
| C# | [Roslyn syntax trees](../../apps/worker/csharp.ps1) in PowerShell 7 | Same-namespace class methods, concrete fields, synchronous and expression-bodied actions, literal ASP.NET MVC route and verb attributes | Requires pwsh with Microsoft.CodeAnalysis.CSharp available. Set REPORBIS_PWSH to a specific executable if needed. No assembly loading from projects, semantic binding, Minimal API inference, generated code expansion or DI container resolution. |

The [resolver](../../apps/api/typed.ts) checks name and argument count and withholds duplicate matches. It does not infer runtime dispatch. Missing PowerShell marks C# files failed while other languages remain available. Import lists are evidence of imports, not proof of a resolved dependency. For Go use literal patterns such as `GET /orders/{id}` with a named two-argument handler. For C# use an explicit Microsoft.AspNetCore.Mvc import and public instance actions. Configuration-driven routes remain unknown.

Discovery selects up to 320 JS, TS, Python, Java, Go and C# files together, up to 128 KiB each and 4 MiB total. Single-file outlines are limited to 64 KiB. The shared graph stops at 10,000 nodes and 22,000 edges per repository. A scan can be incomplete even when every selected file parsed.

## MARK_5.20 · Breaking changes

Select **Breaking changes**. Filter by name, type or repository and choose a definition. Preview removal changes nothing in the repository. The [comparison](../../apps/web/src/revisions.ts) uses the previous graph after sync so callers of a removed definition remain visible.

| Definition | Signal checked | How to interpret a dependent |
|---|---|---|
| HTTP and OpenAPI | Missing method and path, changed operation ID, ambiguous definitions | Parameter names are normalized. A matching request is a candidate. |
| Package export | Missing entry, changed module format or positional shape | Required, optional and rest positions are compared when available. Type and return compatibility need review. |
| Prisma field | Missing field or changed type, arity, ID flag or mapped table | A caller accesses the model. Specific field use remains unproven. |
| Kafka or RabbitMQ | Loss of a publisher or subscriber group within a repository | Peers share a broker kind and channel. Runtime delivery is unknown. |

The reverse traversal visits up to 500 nodes, records one path per node and stops at ambiguous service links. Filter to narrow lists over 200 definitions. Line moves alone are ignored. Renames may appear as missing definitions. Missing files, parsing gaps, priority limits or changed configuration can look like removals. A clean comparison cannot certify backward compatibility.

## MARK_5.21 · Incremental public GitHub sync

**Recheck workspace** scans the selected commit IDs again. **Sync latest** obtains new default branch commits and manifests, checks public repository identities, then builds the replacement graph. **Last sync** lists previous and current commits and counts cache hits and reused blobs. Follow links in the comparison to inspect the earlier evidence. Switch to **Preview removal** for current evidence.

The [public cache](graph-reuse.md) reuses a graph only for the same repository ID, tree and analysis profile. Verified bytes from unchanged Git blobs, including selected contracts, schemas and lockfiles, can be reused in server memory. A changed tree is resolved again in full to catch indirect changes and deletions. Source bytes are not persisted by this cache.

Sync is user-triggered. There is no webhook or background subscription. Revisions are checked sequentially and can represent different instants. A denied request, identity mismatch, failed refresh or cancellation withholds the replacement workspace. Reanalyze URLs if a repository has been replaced. The comparison lasts for the current workspace view and is cleared on recheck, navigation out of the view or a new sync. Earlier public results and the local cache are not a private-data access control system.

## MARK_5.22 · Ask RepOrbis

Choose **Ask RepOrbis**, filter the symbol list and select the exact file and declaration. The first 150 matching symbols are shown. Choose one of the suggested questions or type a short English question about that selection.

- “Who calls this?” follows direct incoming edges.
- “What does it call?” follows direct outgoing edges.
- “What breaks if removed?” looks for transitive callers.
- “Which database tables are accessed?” follows reachable model operations. Confirm physical tables separately.

The [local classifier](../../apps/web/src/answers.ts) uses nearest-neighbour matching over token sets from labeled questions. It requires a similarity of at least 0.62 and a lead of at least 0.12 over the next intent. Wording can still be misclassified. Check the interpreted intent above the results. The graph supplies every claim and citation. Example citations are synthetic. Public citations point to pinned source.

The tool visits up to 500 nodes, follows up to eight links per path and displays up to 20 claims. It withholds answers for weak or ambiguous matches and explains missing paths. It does not send questions to a model service, execute instructions from repository text, infer deployment status or authorize changes. Open-ended generation and production readiness are outside this local release.

