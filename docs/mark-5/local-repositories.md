# MARK_5.2 | Scan local Git repositories

Run from the RepOrbis project root with dependencies installed, Git and Node 24. Use trusted, non-sensitive repositories that you are authorized to analyze. The scanner is a local command. No server, provider credentials or GitHub connection is needed. The synthetic browser application remains separate.

## Try a working change first

```powershell
npm.cmd run scan:example
```

This example also requires Python 3.10+. It creates temporary orders and checkout repositories, scans two revisions and prints paths for the original and updated offline HTML reports. Open the updated report and expand Order.currency. Compare it with Order.total and the unresolved read in legacy.ts. [Recorded example](../../validation/mark-5/local-impact-20261220.html)

## Scan your selected roots

Replace the paths with the local Git roots. The aliases are stable display names. Use lowercase letters, digits, underscores and hyphens, beginning with a letter.

```powershell
npm.cmd run scan -- "portal=C:\Projects\Shop Portal" "orders=C:\Projects\Orders"
```

Each root must contain a normal .git directory. The scanner resolves each HEAD to a commit before loading trees. Uncommitted changes are excluded. To replay a specific revision use `alias@FULL_COMMIT=path`, replacing FULL_COMMIT with the entire lowercase Git object ID. All repositories can be pinned separately.

Open the HTML path printed by the command. Language counts use tracked file extensions. They do not establish compiler support. Read the package relationships before interpreting the field graph.

| Status | Interpretation |
|---|---|
| Candidate | A root dependency name matches another selected root package. Confirm the actual source independently. |
| Ambiguous | More than one selected package has this name. |
| Version mismatch | An exact declared version disagrees with the provider. |
| Linked | The operator explicitly selected the provider, the version matched and its TypeScript entry was available. |

After verifying the source mapping, rerun with a consumer-to-provider link. Repeat the flag for additional relationships.

```powershell
npm.cmd run scan -- "portal=C:\Projects\Shop Portal" "orders=C:\Projects\Orders" --link=portal:orders
```

The first adapter requires a root package.json dependencies entry with an exact numeric version such as 1.0.0. The selected provider must have the matching name and version, no exports map and a types, typings or main entry directly naming an included .ts file. This mapping is a user assertion. It cannot verify the installed artifact, registry, lockfile, build or deployment. No package installation or repository scripts are needed.

## Interpreting the result

The graph lists exported named function callers for each supported TypeScript interface property and follows up to three repository crossings. Locations on the path are declarations. An unresolved read points to the actual occurrence. Compiler diagnostics conservatively suppress confirmation for affected repositories. A missing or deleted path never certifies safe removal.

Run again using the same aliases and canonical roots to compare the previous scan. Labels, relative paths and callers determine the path comparison. Changed mappings or shifted coverage can also explain a difference. Changing the set of roots creates a separate history. The command performs a full scan each time.

## Scope and storage

- The default Windows output directory is `%LOCALAPPDATA%\.reporbis\local`. REPORBIS_DATA_DIR overrides the parent. The disposable example uses the examples subfolder. Keep results outside scanned repositories.
- The SQLite history and offline HTML contain repository metadata, relative paths, commit IDs, symbol names and relationships. Source excerpts and dependency URLs are excluded from the intended output. Metadata can be sensitive. Files are unencrypted and retained until removed. Do not connect customer data before the [pilot gates](../../validation/mark-2/MARK_2-pilot-protocol.md).
- The current limits are 12 repositories, 500 small .ts inputs overall, up to 201 selected entries per repository including the manifest, 8 KiB per TypeScript file, 128 KiB per manifest, 500 fields and 5,000 extracted edges. Oversized trees, invalid inputs and graph limits can stop a scan. Skipped files reduce coverage.
- Exclusions include symlinks, submodules, declarations, generated directories, unsupported names and extensions. No recursive discovery of nested package roots, path aliases from tsconfig, semver ranges, JSX, dynamic calls, linked worktrees or hosted connectors. This is a bounded TypeScript adapter for a trusted desktop, without a hostile-code sandbox.

[Validation record](../../validation/mark-5/local-repositories.md) · [CLI](../../apps/local/scan.ts) · [Git reader](../../apps/local/git.ts) · [Package resolution](../../apps/local/workspace.ts) · [Report](../../apps/local/report.ts)
