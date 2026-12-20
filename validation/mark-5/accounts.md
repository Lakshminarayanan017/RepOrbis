# MARK_5.3A | RO-M5-20261220-04

## MARK_5.3B | RO-M5-20261220-05

Windows, Node 24. TypeScript and the 34-module web build passed. All five account tests passed with mocked provider data. New coverage includes zero-installation discovery, selection isolation, public-only URL validation, no authorization header on guest requests, refusal to follow redirects, a private repository with no contents request, and a pinned manifest match. Run `node --import tsx --test tests/accounts.test.ts`. Source indexing and private access remain out of scope.

## Earlier account checks

[Account setup](../../docs/mark-5/accounts.md) · [Automated cases](../../tests/accounts.test.ts)

The Windows TypeScript check and Vite build passed. All three isolated account tests passed using synthetic provider responses. Tests covered invalid state, provider substitution, missing browser cookie, expiry, replay, Google identity followed by GitHub authorization, session rotation, filtering private repositories, denial of a forged selection, a simulated rate limit, logout and origin checks.

The GitHub App and Google web client were registered. The local Google credential passed Windows encryption and server configuration loading. A subsequent broader test run was interrupted by automatic review over unrelated telemetry. No live provider sign-in, GitHub installation, repository selection or end-to-end source import is claimed.

After owner setup, sign in with each provider separately. Verify the selected public test repository is offered and no others appear. Remove its installation grant, refresh, verify the selection disappears, then sign out and confirm that the authenticated endpoints no longer return data. Record a separate run without tokens, codes or personal identifiers.
