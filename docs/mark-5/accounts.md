# MARK_5.3B | Desktop accounts and public GitHub analysis

## No installation required

Open Account and paste up to 12 public HTTPS GitHub repository URLs, one per line. Choose **Analyze public repos**. No sign-in is needed. The server checks public visibility, retrieves the latest default-branch commit and reads only the root package.json at that revision. Expand the results to inspect dependencies and pinned commit links. Matching names produce possible relationships only. This view does not clone, execute or index source files.

After GitHub sign-in, **My public repos** automatically lists public repositories owned by the signed-in account. Use URLs for organization repositories. Check repositories to include them with pasted URLs. Save selection to remember the checked IDs for this session. The optional GitHub App tab maintains a separate selection. Refreshing access restores saved selections. Private access stays disabled.

The public API requests use no credentials. GitHub request limits may interrupt a scan. Retry later if access cannot be verified. Missing manifests, missing branches and unsupported ecosystems can leave the graph empty. [GitHub repository listing](https://docs.github.com/en/rest/repos/repos#list-repositories-for-a-user) · [Contents API](https://docs.github.com/en/rest/repos/contents#get-repository-content)

Use [Account](http://127.0.0.1:4317/account) after restarting the server with `npm.cmd start`. Use the numeric loopback address and port 4317. The [synthetic demo](http://127.0.0.1:4317/) has a separate demo token. Signing in does not give an account access to the [local scanner](local-repositories.md) or private company data.

## Owner setup

| Registration | Callback |
|---|---|
| [Google Cloud · RepOrbis](https://console.cloud.google.com/auth/clients?project=reporbis) | http://127.0.0.1:4317/auth/google/callback |
| [GitHub · RepOrbis Local](https://github.com/settings/apps/reporbis-local/client_secrets) | http://127.0.0.1:4317/auth/github/callback |

1. Use the same Windows account that will run the server. Setup and startup use built-in Windows PowerShell. The Google registration uses an external testing audience and only requests openid and profile. If access is denied, verify the selected test account in the [audience settings](https://console.cloud.google.com/auth/audience?project=reporbis).
2. For a new Google credential, run `npm.cmd run setup:auth -- google` and enter the downloaded Google web client JSON path. Keep the original download private. For GitHub run `npm.cmd run setup:auth -- github` and paste the client secret into the masked prompt. A lost one-time value requires a replacement in GitHub. Do not paste credentials into chat or source files.
3. The [setup script](../../apps/api/configure.mjs) stores Windows user-encrypted client secrets in the ignored .env.local-secrets directory. Keep this directory out of archives. A separate server can supply GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET and GITHUB_APP_SLUG through a trusted process environment. Do not put secrets in Vite variables. Restart after any change.
4. Optional only for testing the installation tab. Use [Install App](https://github.com/settings/apps/reporbis-local/installations) with only selected public test repositories and read-only metadata. Do not install for all repositories or select private repositories. The GitHub API returns metadata for the installation before the server filters results.
5. Choose Google and then Connect GitHub, or sign in directly with GitHub. Refresh access after installing. Choose up to 12 public repositories. Save selection for the current session. No code is downloaded. Sign out to discard the selection and server token. Revoke provider grants separately in the provider's account settings if needed.

## Boundaries

[Account routes](../../apps/api/accounts.ts) exchange one-use browser-bound codes server-side with PKCE. Google identity comes from the provider's UserInfo endpoint. Google and GitHub IDs remain distinct even if email addresses match. A connected GitHub session is temporary. OAuth state expires in five minutes and local sessions expire in one hour or on server restart. Tokens are held in process memory. The repository list is checked again on save. A provider outage suppresses access.

This is a loopback development flow. Production still requires HTTPS, secure cookies, managed credentials, durable identity and organization policies, revocation tests and the [privacy gates](../../validation/mark-2/MARK_2-pilot-protocol.md). No remote indexing, repository writes or private-data approval is included.

[Google web OAuth](https://developers.google.com/identity/protocols/oauth2/web-server) · [GitHub App user tokens](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app) · [Validation](../../validation/mark-5/accounts.md)
