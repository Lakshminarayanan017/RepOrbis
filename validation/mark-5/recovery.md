# MARK_5.1 | RO-M5-20261220-02

Windows desktop, synthetic fixtures, temporary databases. [Run instructions](../../docs/mark-5/README.md) · [Previous measurements](README.md)

The TypeScript check and Vite build passed. The local Node 24.24.0 run passed all 10 automated tests plus the separate Chrome test. The desktop default Node 22.19.0 passed the four recovery tests after deferring IPC disconnect until the next event loop turn. Node 22 reported the experimental SQLite warning.

| Exercise | Observed |
|---|---|
| [Two writer connections](../../tests/recovery.test.ts) | An unexpired claim blocked the second writer. At simulated expiry, both the old completion and a later cancelled completion failed. A duplicate completion could not advance revision 1. |
| [Interrupted transaction](../../tests/interrupt.ts) | A temporary SQLite trigger terminated the process with exit code 77 immediately after the active pointer update. Reopening exposed only revision 1. Advancing the test clock allowed a replacement to publish revision 2. |
| Receipt check | Replacing the serialized payload with an empty object caused a read error after reopening. |
| Actual child analysis | Three profiles survived a close and reopen. Unchanged input retained revision 1. A forced refresh advanced each to 2 and both baseline revisions matched the original content. |
| [Impact suite](../../tests/impact.test.ts) | All six existing API, traversal, scope and publication tests passed. |
| [Browser](../../tests/browser.mjs) | The built UI read a disk-backed index, retained the existing graph and showed the warning on focus during a pending refresh and on reload after a simulated failure. The previous workflow and mobile-width checks passed. |

Reproduce with the build, test and browser commands in the [original run](README.md). The recorded checks used the local Node entry points directly. Browser requests were routed into the Fastify handlers without a listening port. Evidence covers process interruption during a SQLite transaction and simulated lease expiry. Disk failure, power loss, scheduled background monitoring, long-running jobs, load, private repositories and full C07 acceptance remain unverified.
