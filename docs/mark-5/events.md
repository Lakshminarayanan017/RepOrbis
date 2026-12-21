# MARK_5.18 Message tracing

Open **Workspace → Services → Events** after a scan. Filter by broker, channel or repository. Select a channel to inspect the publisher, subscription and handler. The public view links to lines at the scanned revision. The [local example](http://127.0.0.1:4317/account#events-example) embeds synthetic source.

## Follow an order

Choose **orders.created** and **Trace publishOrder**. In the example, Checkout publishes a Kafka message. Payments registers billOrder, which sends to the RabbitMQ queue receipts.ready. The Subscriptions handler saveReceipt calls logEnrollMember, which contains a Prisma audit write. Expand the source lines to check each step. Turn off **Include candidate links** to remove both messaging transitions.

Choose **Back to events** and look for **orders.returned**. This topic has a publisher with no detected subscriber. Its [request flow](flow.md) shows a gap. No matching code in a partial scan cannot rule out a deployed listener.

## Matching rules

| Library | Publisher | Listener |
|---|---|---|
| KafkaJS | producer.send with a literal topic | consumer.subscribe with a literal topic or array of topics, paired to one run call on the same binding with an eachMessage or eachBatch handler |
| amqplib | sendToQueue or publish through the empty default exchange | consume on a channel created through an awaited connection and an awaited createChannel or createConfirmChannel call |

The scanner follows supported JavaScript and TypeScript constant bindings to the imported library. Multiple run calls or an unresolved handler block the corresponding handler link. Independently registered consumers remain separate candidates. The same channel spelling on different broker types never pairs. Event edges participate in outgoing request flows only. Incoming code impact remains unchanged.

Matching uses the broker type and exact channel spelling. The scanner cannot establish cluster, virtual host, consumer group membership, competing delivery, message order or runtime effects. Verify those against deployment configuration. No broker connection is opened. The event records contain channel names, source positions and node references. They omit message bodies, connection arguments, credentials and headers.

## Coverage limits

Names use up to 200 ASCII letters, digits, underscores, dots or hyphens, starting with a letter, digit or underscore. Dynamic names, named exchange routing, topic patterns and arbitrary client wrappers remain unsupported. Skipped sites count recognized operations with unsupported inputs or over the site budget. Unrecognized client code can leave additional gaps. Scans keep up to 2,000 event sites per repository. When a channel would exceed 10,000 workspace event links, that channel's transitions are withheld and its publishers show gaps. The cache profile changed to force fresh extraction.

[Measurements and reproduction](../../validation/mark-5/events.md)
