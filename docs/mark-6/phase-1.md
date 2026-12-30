# MARK_6A · Phase 1 repository ingestion

This stage extends the [MARK_5 local release](../mark-5/pre-mark-6.md). It covers discovery and snapshot reliability. [Evidence and remaining gates](../../validation/mark-6/review-20261230.md) determine whether Phase 1 can close. MARK_6B covers subsequent intelligence work.

See [provider and worker controls](providers.md) for GitLab, Gradle and .NET membership, GitHub cache eviction and optional container execution.

The [30 December update](verification.md) adds nested mappings, GitLab LFS manifest verification and a hosted test workflow.

## Local repositories

Use a trusted, non-sensitive Git checkout with a normal .git directory. A checkout from another hosting service works through local Git without a provider login. This does not test that provider's API or permissions. With the project dependencies installed, run these PowerShell examples from the project root.

```powershell
npm.cmd run --silent inventory -- project=.
npm.cmd run --silent inventory -- --files project=.
npm.cmd run --silent inventory -- --clean project=.
npm.cmd run --silent inventory -- --resume project=.
```

- Each alias gets one JSON result. Use multiple arguments for multiple repositories. Paths containing spaces need quotes around the entire argument.
- A bare alias uses the committed HEAD. To select a specific revision, use a full commit ID, `project@refs/heads/main=.` or `project@refs/tags/v1=.` with a ref present in that checkout. Branch and tag names support ASCII letters, digits, underscores, periods, slashes and hyphens, subject to Git ref validation. Both inventory and the [TypeScript impact command](../mark-5/local-repositories.md) accept these pins.
- Compare the counts of added, changed and removed visible paths with the previous complete inventory for the same alias, checkout and policy. A rename counts as a removal and an addition. A mode-only change with the same blob ID is invisible to this comparison. Reusing an unchanged commit skips enumeration. A changed pin rebuilds the listing, then compares blob IDs.
- The command stores metadata including paths and object IDs in inventory-6a.sqlite under REPORBIS_DATA_DIR or the existing local .reporbis directory. Use a directory outside the checkout. The store is local and unencrypted. It contains the last published inventory and job state per key. Source bodies are not stored in these records.
- After an interruption, use `--resume` with the original alias and path. It uses the saved commit even if HEAD moved. A crashed job can hold its lease for up to two minutes. A competing or expired writer cannot publish over a replacement. A failed run retains the previous published snapshot. Rebuilding with `--clean` bypasses the stored receipt and pins the requested revision again. Verify the intended commit before rebuilding.
- The local inventory keeps the first 100,000 eligible regular files in Git tree order. Check `skipped.limit` before using the result. A positive value counts additional eligible paths. No change counts are returned when either inventory reached that limit with omitted paths. The separate impact scanner retains its narrower TypeScript limits.

## Large local inventories

As of 22 December, the local listing accepts up to 32 MiB of raw Git output and 250,000 tree records before exclusions. Exceeding either hard limit fails the job. A previously published snapshot remains available in the store. The reader decodes records individually from the bounded buffer, filters paths and checks sizes in batches of up to 4,096 distinct retained blob IDs. Other Git commands retain the 8 MiB output cap. Missing or inconsistent size replies fail the job.

The inventory CLI starts one [worker](../../apps/local/inventory-worker.ts) per alias in sequence. Each has a 110-second timeout, a 384 MiB V8 old-space setting and a 96 MiB captured output limit. Native allocations, buffers, Git child processes and the supervisor can consume additional memory. These controls provide no operating-system access isolation. Continue using trusted local checkouts.

A failed alias sets a nonzero exit status. Independent aliases can still succeed. A child mapping needs a successful parent. A worker terminated during indexing can leave a two-minute lease. A timeout during output can occur after publication, so inspect the saved pin on retry. See [scale measurements and reproduction](../../validation/mark-6/scale.md).

## Public GitHub discovery

Open **Account → Analyze public repos → Files → Project roots**. A marker identifies a possible project. A member label points to a workspace declaration. Filter by a project, then inspect a file and its pinned outline. Clear the folder filter to return to the whole tree. This control is a view filter, not an access boundary.

The [tree reader](../../apps/api/tree.ts) lists up to 25,000 eligible files. A truncated recursive listing or oversized response triggers a breadth-first walk from the same commit tree. The fallback checks subtree IDs, reuses repeated trees and prunes known exclusions. It permits up to 32 distinct tree requests, a 24 MB serialized response budget, 2,048 queued directories and 50,000 candidate entries. A failed walk can retain the initial explicitly partial listing. It never appends recovered paths to the original prefix. Quota errors and cancellation stop delivery. The code graph still analyzes at most 320 selected source files and 4 MiB per repository. Listing coverage and tracing coverage differ.

Each request rechecks public visibility and identity before returning evidence. One discovery request runs per server and four can wait. Further requests receive HTTP 429. Deadlines include waiting time. The server discards cancelled waiters. A graph cache receipt covers its extraction profile, policy, repository ID, tree and payload. A damaged entry becomes a cache miss.

## Project membership and exclusions

The [project detector](../../apps/worker/projects.ts) considers up to 64 selected manifests, each up to 64 KiB and at most 1 MiB in aggregate. It checks npm and Yarn package.json workspaces, pnpm package patterns, simple Go work use directives and literal Maven module lists. Supported package patterns include literal segments, whole-segment `*` and `**`, one embedded `*` per segment and leading `!` exclusions. Complex globs and unresolved configuration are gaps. A matching nested marker can still have an unreadable manifest. Membership does not prove an import, runtime dependency or active build profile.

Framework indicators include selected JS dependencies, Python requirement names, Spring Boot artifact names and the ASP.NET Web SDK. These are hints. The Files view lists up to 200 project roots and allows path search across the inventory. Unsupported languages remain inventory entries. The existing six source analyzers are unchanged.

Set an optional environment variable before starting the server or running a local command. For example, in PowerShell use `$env:REPORBIS_EXCLUDE = '["internal/fixtures","tools/generated"]'`. Clear it with `Remove-Item Env:REPORBIS_EXCLUDE` when finished. These are case-sensitive repository-relative paths. A directory excludes itself and descendants. Up to 64 literal paths are accepted. Invalid rules fail startup or the scan. Built-in exclusions still apply. Exclusion policies partition caches. Old entries remain subject to their existing retention periods.

Symbolic links are skipped. Submodules are counted and skipped by default. See [local submodule and LFS options](local-objects.md) for explicit mappings, object verification and the updated cache keys. Standard Git LFS pointers are identified without fetching objects. The local inventory checks up to 4,096 small candidate files and reports remaining candidates. The public graph withholds selected source pointers and shows a coverage warning. Neither receipts nor process limits guarantee isolation against hostile input. The optional Docker Desktop control probe passed for the pinned fixture. Private access and broader hostile-input testing remain open.

