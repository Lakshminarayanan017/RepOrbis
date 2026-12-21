# MARK_5.13 workspace impact

[Open the local example](http://127.0.0.1:4317/account#workspace-example) with the server running. This sample uses four synthetic repositories. Select charge and follow the incoming calls to placeOrder and buyNow. Search for submitOrder and choose Further to inspect a third step. The source snippets come from the bundled example.

## Public workspace

Analyze public repositories together on Account. Choose Workspace and Build workspace graph. The browser scans available revisions sequentially. Cancel or change tabs to stop. Recheck clears the old graph and requests the same pinned revisions again. Run a new public analysis to move to newer commits. An access error, rate limit or changed revision in a requested graph withholds the combined result. The repository count shows how many selections had a revision. Access is checked during scans, not continuously.

Each file and function has a workspace ID scoped to its repository. Each change target has a matched incoming package call. RepOrbis walks incoming calls, prioritizing static paths. Repository crossings always remain candidates. Files with top-level calls can appear as callers. The graph excludes unrelated definitions, imports and ownership guesses.

Read from the change target toward its callers. Solid lines indicate local static calls. Dashed lines indicate candidates. The view draws up to three columns with five callers per level. Select a result from the searchable, paged list to bring its path into view. Earlier and Further move two steps. The evidence panel shows pinned source links. Caller totals include distinct nodes, while the workspace summary counts cross-repository call sites.

## Version limits

The eligible root package-lock.json is limited to 1 MiB. RepOrbis checks its size and Git blob identity against the selected tree. It keeps only the relevant direct dependency versions from npm lockfile versions 2 and 3. Unsupported formats, missing files, links, aliases and invalid entries cannot confirm a version. A usable pin that differs from the proposed provider version suppresses the function match. A missing pin leaves [manifest-compatible candidates](package-calls.md) eligible. The npm link opens the pinned lockfile at its first line.

Matching versions do not prove the installed artifact, deployment or runtime impact. Partial scans and unsupported languages can omit callers. This view groups calls by repository and distance from a target. Service boundaries and ownership still require independent evidence.

[Validation](../../validation/mark-5/workspace.md)
