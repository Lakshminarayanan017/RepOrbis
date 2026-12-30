# MARK_6A local submodules and Git LFS

22 December 2026 · [Inventory guide](phase-1.md) · [Validation](../../validation/mark-6/local-objects.md)

Use trusted, non-sensitive local repositories with the required Git objects already present. The two options are independent. Without them, submodules are counted and standard LFS pointers are withheld from analysis. Neither option changes public GitHub ingestion.

## Select a submodule

Run from the RepOrbis project root. Replace the paths with your approved local checkout paths.

```powershell
npm.cmd run --silent inventory -- shop=../shop billing=../shop/modules/billing --module=billing:shop:modules/billing
npm.cmd run --silent scan -- shop=../shop billing=../shop/modules/billing --module=billing:shop:modules/billing --lfs
```

The three fields identify the child alias, parent alias and exact repository-relative path. Select both repositories. Pin only the parent. RepOrbis resolves the parent commit, checks for a Git entry of mode 160000 at that path and uses its recorded child commit. A standalone local clone also works if it contains that commit. For an initialized submodule with a Git directory pointer, the worktree must match the selected path and its administrative directory must resolve inside the parent's `.git/modules`.

The commands never initialize a submodule or use a URL from `.gitmodules`. The [30 December update](verification.md) extends the original single-level implementation to explicitly mapped nested modules. An explicit mount records provenance. Package linkage still requires the [existing impact checks](../mark-5/local-repositories.md). Parent exclusions apply to mapped child paths alongside ordinary repository exclusions.

Inventory publishes per repository. A failed child can leave a successful parent result. Inspect the process exit status and each alias. Repeat all options and aliases with `--resume`, omitting explicit pins. A saved child revision that differs from the parent gitlink is rejected. Run a fresh inventory if a child was never saved or the mapping has changed.

## Verify local LFS objects

```powershell
npm.cmd run --silent inventory -- --lfs project=.
npm.cmd run --silent scan -- --lfs project=.
```

The reader recognizes standard three-line v1 SHA-256 pointers. It checks the conventional local Git LFS object store, rejects symbolic links along the object path and verifies size and digest. Custom stores, extension pointers and downloads are unsupported. Each opt-in inventory rechecks local objects even at an unchanged commit.

| Inventory status | Meaning |
| --- | --- |
| verified | Local bytes matched the pointer. Parsing and tracing can still be incomplete. |
| missing | A required file or directory was absent. |
| invalid | Pointer validation, file size or digest failed. |
| over-budget | The declared size exceeded a limit. |
| unsafe | A path check or file operation failed. |

Inventory checks selected manifests and up to 4,096 candidate files of 120 to 1,024 bytes. It limits LFS reads to 8 MiB per object, 64 KiB per selected manifest and 32 MiB per repository. Snapshots keep paths and outcomes without object bodies. The impact command considers only its selected inputs, with limits of 8 KiB per TypeScript source and 128 KiB for the root package manifest. Reports show LFS counts and mapped parent revisions. A verified object may still contain an unsupported source format.

## Workspace matching and cache change

Package workspace declarations now support one wildcard within a segment, including `api*-v1` and `!packages/hold-*`. The wildcard cannot cross a slash. More complex patterns can leave a manifest gap. The inventory and public graph cache keys changed to avoid serving older membership results. Start with a fresh inventory after upgrading. Earlier local records remain on disk.

These checks assume a trusted, stable filesystem. They do not provide isolation against hostile repositories or concurrent path replacement.
