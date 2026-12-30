# Phase 1 verification and advanced repository layouts

30 December 2026 · [Results and remaining decisions](../../validation/mark-6/review-20261230.md) · [Provider controls](providers.md)

## Nested local repositories

Both local inventory and impact analysis support explicitly selected nested submodules. A mapping identifies the child alias, its immediate parent and the child path relative to that parent. For example, a shop may contain a billing module that itself contains a shared currency library.

```powershell
npm.cmd run --silent inventory -- shop=../shop billing=../billing currency=../currency --module=billing:shop:modules/billing --module=currency:billing:lib/currency --files
```

Each checkout can be a separate local clone or an initialized submodule at the declared location. Select only trusted, approved repositories. The scanner resolves parents before children regardless of command argument order. Only a top-level repository accepts an explicit revision. Each child uses the commit recorded by its parent, even if the child checkout moved. RepOrbis never fetches a URL from a repository's submodule configuration.

- Reuse the mappings with `--resume` and omit top-level pins. The saved child revision must still match its parent's recorded revision.
- Exclusions apply relative to every ancestor and the selected repository. For example, `modules/billing/lib/currency/private.ts` excludes that file from the nested currency inventory.
- Each child can have one parent. Cycles, duplicate parent locations and chains deeper than 12 mappings are rejected. The impact command retains its overall limit of 12 repositories. The isolated command still accepts one checkout.
- A failed parent blocks its descendants. Independent successful inventories remain available. Review the exit status and result for every alias.

## GitLab LFS manifests

```powershell
npm.cmd run --silent inventory:gitlab -- https://gitlab.com/group/project --lfs --files
```

Replace the example URL with a public GitLab.com project. Without `--lfs`, standard LFS pointers in selected manifests are reported as pointers and produce discovery gaps. With the flag, the adapter verifies the pointer blob and requests the [raw file at the pinned commit](https://docs.gitlab.com/api/repository_files/#retrieve-a-raw-file-from-a-repository). It requires the exact byte count and SHA-256 digest from the pointer before using the file. Access is rechecked before delivery. The adapter rejects redirects and withholds results on integrity or authorization failure.

Only selected workspace manifests qualify. The 64 KiB per-file and 1 MiB aggregate manifest limits apply, including pointer reads. Oversized objects are marked over budget. This option does not download arbitrary assets, inspect private projects, or change the GitHub graph.

## Docker Desktop check

Run `npm.cmd run verify:docker` from the repository root after installing dependencies and pulling `node:22.19.0-bookworm`. This command resolves the local image ID, runs the control probe and checks the pinned 292-file inventory. It creates a fresh timestamped JSON file under `validation/mark-6/`. A missing image or failed control leaves the result unverified. The command never pulls an image or pushes changes.

## Public network check

Run `npm.cmd run verify:live` in the project root with internet access and default exclusions. This runs the existing public provider probes for Express on GitHub and the GitLab CLI project on GitLab.com. It writes a fresh JSON report in `validation/mark-6/` and exits with an error if either probe is unverified. No provider token is required.

## Large public repository check

Run `npm.cmd run verify:large` with internet access. The [download helper](../../research/mark-6/large.mjs) fetches two revisions of Microsoft's TypeScript repository into a temporary directory. It does not check out or run upstream code. The [comparison](../../research/mark-6/history-parity.mjs) verifies visible paths, object IDs, changes, reopened inventories and clean rebuilds. A successful run saves a timestamped JSON file in `validation/mark-6/`. The helper removes the temporary clone after the run. This step is separate from the public API checks.

## Hosted checks without installing Docker locally

A runner is a machine that executes tests. The [manual workflow](../../.github/workflows/phase-1.yml) uses a temporary GitHub-hosted Linux runner. It never runs on push. Use only in a repository approved for GitHub Actions and public internet access. It requires the full RepOrbis Git history including commit `08cf689` and read access to the checkout. GitHub Actions usage may count against the repository's allowance.

1. Once the workflow and associated code are on the default branch, open **Actions** on GitHub.
2. Select **Phase 1 public verification**, then **Run workflow** on the branch to check.
3. Inspect every job step and download **phase-1-verification**. Check that the revision matches the intended commit. Missing records indicate incomplete evidence.

The job installs locked dependencies, runs live GitHub and GitLab probes, pulls the Node 22.19.0 Bookworm image and passes its local image ID to the isolated worker probe. It also clones two revisions of the public TypeScript repository without checking out or running its code. The history benchmark compares paths and object IDs, change counts, cache reuse and rebuild parity. It shares RepOrbis path policy and does not independently validate the policy itself.

The workflow grants read-only repository contents permission, disables persisted checkout credentials and uploads only the measurement directory for seven days. No private repository test credentials are requested. The control probe measures the container's effective settings. Passing it alone would not establish safe handling of every hostile input or private pilot readiness.
