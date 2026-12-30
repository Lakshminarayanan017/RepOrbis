# Permission lab verification on 30 December 2026

On Windows with Node 22.19.0, the [fixture tests](../../tests/private-fixture.test.mjs) passed 4 of 4 using simulated provider responses. The combined run with the [authority](../../tests/authority.test.mjs) and [tenant](../../tests/tenant-access.test.mjs) suites passed 12 of 12 in 33.29 seconds with zero failures, cancellations or skips.

The tests executed the generated workflow's JavaScript for both roles. They checked credential omission on anonymous reads, ref pinning, redirect refusal, exact content matching, identity and visibility changes, revocation responses, rate limits and sanitized failure messages. The new Git checkout had a clean working tree, no remote and exactly two tracked files. Git fsck passed.

Reproduce with `node --import tsx --test --test-concurrency=1 tests/private-fixture.test.mjs tests/authority.test.mjs tests/tenant-access.test.mjs`. See the [hosted procedure](../../research/mark-6/permission-lab.md). No GitHub repository was created remotely and neither hosted job has run. The [scenario review](controls-20261230.md) remains open.
