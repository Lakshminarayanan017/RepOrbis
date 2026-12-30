# Disposable GitHub permission lab

The [generator](private-fixture.mjs) prepares an independent temporary Git repository with a synthetic TypeScript file and two manual workflows. It never copies the RepOrbis checkout, sets a remote or pushes. The public application's repository filters stay in place.

## Run locally

From the RepOrbis root run `node --test tests/private-fixture.test.mjs tests/revocation.test.mjs` for simulations. Run `npm run --silent prepare:permission-lab` to create a fresh local checkout. Keep the printed directory for the push. The operating system can remove temporary directories.

## Optional hosted check

Only use an empty private GitHub repository named `reporbis-permission-lab` under a controlled account. Leave the README, license and ignore file unchecked. Use synthetic data only. Run these commands in PowerShell from RepOrbis, replacing OWNER with the intended account.

```powershell
$lab = npm.cmd run --silent prepare:permission-lab
if ($LASTEXITCODE -ne 0 -or !$lab) { throw "Preparation failed" }
git -C "$lab" ls-tree -r --name-only HEAD
git -C "$lab" push https://github.com/OWNER/reporbis-permission-lab.git main
```

Check that only sample.ts, .github/workflows/permissions.yml and .github/workflows/revocation.yml appear before pushing. On GitHub open Actions, choose RepOrbis synthetic permission check and run it on main. The workflow uses only the job token. Never paste a token into chat or save one in a file. Record each job's result without sharing repository metadata. Remove the disposable project when no longer needed.

## Interpretation

The reader job requests contents read permission. The limited job requests no additional permissions. Each checks repository identity and private visibility before and after probing the pinned dummy file. Both require anonymous access to return 404. The reader requires the exact dummy bytes. The limited job requires a specific integration denial with remaining quota. Other errors, including ambiguous 404s on authenticated reads, fail the check. Check the workflow permission settings if results are inconclusive.

This is an isolated provider test. It does not attach RepOrbis to any private account or establish live membership revocation. The [private data gate](../../validation/mark-2/MARK_2-pilot-protocol.md) remains in force. See [local results](../../validation/mark-6/permission-lab-20261230.md).

GitHub references include [job permissions](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax) and [repository contents](https://docs.github.com/en/rest/repos/contents).

## Revoke a disposable job token

In the private lab select **Actions → RepOrbis token revocation → Run workflow** on main. This is independent of the [earlier two-role check](../../validation/mark-6/permission-lab-hosted-20261230.md). Use only the built-in job token.

After a successful pinned read and visibility checks, the job calls GitHub's [installation token revocation endpoint](https://docs.github.com/en/rest/apps/installations#revoke-an-installation-access-token) on its own temporary [job token](https://docs.github.com/en/actions/concepts/security/github_token). It requires 204 followed by 401 on the same file and repository metadata with the original token. Any ambiguous response fails the check. If the provider declines self-revocation, record the check as inconclusive. Do not substitute a personal token.

Changing team membership while RepOrbis is serving a request remains a separate experiment.
