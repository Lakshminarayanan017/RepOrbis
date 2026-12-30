# Hosted GitHub permission lab on 30 December 2026

The operator's GitHub Actions screenshot shows two successful manual runs of RepOrbis synthetic permission check on main. This updates the [earlier local results](permission-lab-20261230.md).

| Run | Result | Duration |
| --- | --- | --- |
| 1 | Passed | 22 seconds |
| 2 | Passed | 15 seconds |

## Evidence and scope

The screenshot shows overall status. It omits job logs, the commit ID and individual HTTP responses. The [local generator](../../research/mark-6/private-fixture.mjs) defines a reader job followed by a limited job. It checks that the repository stays private, that anonymous reads return 404, that the reader receives the exact pinned dummy file and that the limited token receives a permission-specific 403. These are the workflow requirements, not independently observed response logs.

The jobs use different tokens. This leaves revocation of a previously authorized identity during a read untested on GitHub. The standalone lab does not exercise the RepOrbis private connector, distributed worker recovery or enterprise approval. The [scenario review](controls-20261230.md) remains open.

Repeat using the [hosted procedure](../../research/mark-6/permission-lab.md). Keep private account identifiers and raw logs out of the public repository.
