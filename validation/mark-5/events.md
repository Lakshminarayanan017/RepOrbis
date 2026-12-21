# MARK_5.18 Event verification

21 December 2026 · [Guide](../../docs/mark-5/events.md) · [Prior model and tracing results](models.md)

Type checking and the production build passed. All 77 automated tests passed with zero skips. The [event tests](../../tests/events.test.mjs) cover a two-broker path, several listeners, broker isolation, ambiguous run registrations, unbound and shorthand handlers, shadowing, option overrides, dynamic names, unsupported exchanges and exclusion of sensitive event data. The existing 500-node test now replaces the new example links along with the other graph inputs.

## Synthetic shop

The shop contains two Kafka topics and one RabbitMQ queue. The measured path from publishOrder to auditEvent.create crossed three repositories. The first transition linked Checkout line 68 to Payments subscription and run lines 71 and 72. The second linked Payments line 70 to Subscriptions line 67. Disabling candidates left only the origin. The unmatched orders.returned publisher showed a gap.

The [browser test](../../tests/events-browser.mjs) exercised channel selection, filtering, subscription evidence, tracing, returning to Events and width at 390 × 844. [Run 32](events-20261221-32.png) showed an oversized search input. [Run 33](events-20261221-33.png) passed the new height check at 1440 × 960. The browser used local Fastify injection, with external requests blocked.

## Public package regression

Run 34 retained the [earlier labels](public-flow.md) for package calls. [Sample A](events-labels-20261221-34.json) matched 13 calls and seven paths, [sample B](events-second-20261221-34.json) matched five calls and four paths, and [sample C](events-holdout-20261221-34.json) matched seven calls and three paths. No extra package calls were reported. These samples do not measure broker detection accuracy. Live message delivery and accuracy on independent KafkaJS or amqplib repositories remain unverified.

## Reproduction

Run from the project root with Node 22.19.0, Chrome and locked dependencies. Use a fresh RO_EVENTS_PREVIEW path for a new screenshot.

```powershell
node apps/worker/build-shop-example.mjs
npm.cmd run build
node --import tsx --test --test-concurrency=2 "tests/*.test.ts" "tests/*.test.mjs"
foreach ($check in 'events','services','flow','models') {
  node --import tsx "tests/$check-browser.mjs"
}
$run = [guid]::NewGuid().ToString('N')
foreach ($set in 'labels','second','holdout') {
  node --import tsx research/mark-5/public-flow.mjs "validation/mark-5/events-$set-$run.json" "validation/mark-5/public-flow-$set.json"
}
```
