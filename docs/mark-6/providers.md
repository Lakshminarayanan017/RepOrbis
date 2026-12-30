# MARK_6A providers and worker controls

22 December 2026 · [Inventory guide](phase-1.md) · [Phase 1 decision](../../validation/mark-6/phase-1-review.md)

See the [30 December update](verification.md) for opt-in GitLab LFS manifests and hosted verification.

## Public GitLab.com inventory

From the project root with project dependencies installed, run the following command against a public project. This example uses a public GitLab project. The [GitLab CLI inventory and replay](../../validation/mark-6/live-2026-12-30T08-53-07-855Z.json) passed on 30 December.

```powershell
npm.cmd run --silent inventory:gitlab -- https://gitlab.com/gitlab-org/cli --files
```

Omit `--files` for a summary. To repeat a revision, add the full 40-character commit ID after the project URL. The [adapter](../../apps/api/gitlab.ts) restricts requests to GitLab.com, refuses redirects, sends no credentials and checks the public project path, numeric ID and repository availability before returning results. It resolves the default branch or supplied revision to a commit and uses that commit on every tree page. A mismatched pin, changed identity, access loss, quota error or inconsistent pagination withholds the result.

Only the command line supports GitLab inventory. There is no private login, persistent GitLab cache, browser graph or GitLab impact scan. Project discovery uses the same path exclusions and workspace detector as local Git. The output omits sizes because the adapter does not fetch every file. It verifies selected manifest bytes against the Git object ID.

- The timeout is 90 seconds. A page has up to 100 entries including directories. The adapter requests at most 50 pages and sets `truncated` if more may remain. Each JSON response is limited to 512,000 bytes.
- At most 64 candidate manifests are considered with 64 KiB per file and a 1 MiB content budget. Oversized or unreadable candidates can produce gaps. Review `truncated`, `skipped`, `layout.gaps` and `layout.skipped` before using the results.
- The implementation references GitLab's [Projects API](https://docs.gitlab.com/api/projects/), [Commits API](https://docs.gitlab.com/api/commits/) and [Repositories API](https://docs.gitlab.com/api/repositories/).

## Public GitHub access changes

GitHub metadata responses recheck access for empty projects, missing revisions and excluded manifests. Discovery rechecks access before delivery, including graph cache hits. With a known numeric repository ID, a visibility or identity mismatch evicts in-process blobs and persisted graph rows across cache profiles for that repository. A final unavailable response also triggers eviction. The service withholds responses on quota and network errors.

Eviction is local to the graph store and serving process. An initial lookup failure without a known ID cannot purge by ID. Other processes, backups, local exports and data already displayed are outside this eviction mechanism. Local inventories and HTML reports are separate, unencrypted records. Changing exclusion rules partitions future reads and does not erase earlier exports.

## Workspace rules

Simple Gradle settings files support single-line literal includes in Groovy or Kotlin syntax and a literal root project name. A nested project such as `:backend:api` needs a corresponding build marker under `backend/api`. Dynamic configuration, custom directory mappings and unsupported settings syntax leave a manifest gap. No build scripts are run.

Classic lowercase `.sln` files support relative C#, F# and Visual Basic project references. The exact referenced file must be in the visible inventory. Missing files and parent-directory traversals leave a gap. Membership is reported at directory level. Solution folders, other project types and solution XML do not establish membership. Start a fresh local inventory after this update because the workspace matching profile changed. Previous records stay on disk.

## Optional container inventory

The [Docker Desktop check](../../validation/mark-6/isolation-2026-12-30T08-47-59-193Z.json) passed on 30 December. Use only approved non-sensitive test repositories. The ordinary inventory command still uses a local worker. The isolated command is a separate one-shot operation and never falls back to the ordinary command.

Use a local Docker engine with Linux containers, cgroup v2 and a locally installed, approved Linux image containing Node 22.19 or compatible, Git and GNU timeout at `/usr/bin/timeout`. The runtime user must be able to read the selected Git metadata. Supply the full immutable local image ID in `REPORBIS_INVENTORY_IMAGE`. No image is downloaded. Run the [control probe](../../research/mark-6/isolation.mjs) first with the RepOrbis checkout and required history available.

```powershell
$run = [guid]::NewGuid().ToString('N')
node --import tsx research/mark-6/isolation.mjs "validation/mark-6/isolation-$run.json"
if ($LASTEXITCODE -eq 0) { npm.cmd run --silent inventory:isolated -- project=. }
```

The [launcher](../../apps/local/isolated.ts) accepts one normal local checkout, optional commit or ref, `--files` and `--lfs`. The database is in memory. There is no resume or module mapping. The [container settings](../../apps/local/container.ts) request no network, no added privileges, no capabilities, a read-only root, user 65534, one CPU, 768 MiB of memory with no extra swap, 64 processes, a 64 MiB temporary filesystem and a 110-second worker deadline. The host command times out after 130 seconds. Only the worker bundle and the selected Git administrative directory are bound read-only. That directory can contain sensitive history and configuration. A trusted image and trusted Docker service are essential.

The standard inventory worker and Git processes now receive a limited set of runtime variables. The worker additionally receives the exclusion policy. This reduces accidental credential inheritance. It does not provide operating-system isolation.
