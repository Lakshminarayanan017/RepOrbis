import test from "node:test";
import assert from "node:assert/strict";
import { extract } from "../apps/worker/code-map.mjs";
import { combine, workspaceImpact } from "../apps/web/src/workspace-graph.ts";
import { flowIndex } from "../apps/web/src/flow-index.ts";
import sample from "../apps/web/src/shop-example.json" with { type: "json" };

const scan = (text) => ({
  ...extract([{ path: "main.js", text }]),
  failed: [],
  skipped: { limit: 0 },
});
function graph(...texts) {
  const results = texts.map((_, i) => ({ name: "test/" + i }));
  return combine(
    { results, edges: [] },
    new Map(results.map((repo, i) => [repo.name, scan(texts[i])])),
  );
}
const kafka = `const {Kafka: Bus}=require('kafkajs');const k=new Bus({brokers:['private-host']});
const p=k.producer(), c=k.consumer({groupId:'private-group'});`;
const amqp = `const amqp=require('amqplib');const conn=await amqp.connect('private-url');
const ch=await conn.createConfirmChannel();`;
test("shop traces across two brokers to a write, retaining both registration sites", () => {
  const g = combine(sample, new Map(sample.maps)),
    trace = flowIndex(g);
  const start = g.nodes.find((n) => n.name === "publishOrder").id;
  const run = trace(start);
  const write = run.destinations.find((d) => d.kind === "Write");
  assert.equal(run.repos, 3);
  assert.deepEqual(
    run.path(write.id).map((e) => e.kind),
    ["Kafka candidate", "RabbitMQ candidate", "calls"],
  );
  assert.deepEqual(
    run
      .path(write.id)
      .slice(0, 2)
      .map((e) => [
        e.channel,
        e.line,
        e.subscription.line,
        e.subscription.runLine,
      ]),
    [
      ["orders.created", 68, 71, 72],
      ["receipts.ready", 70, 67, undefined],
    ],
  );
  assert.equal(trace(start, false).count, 1);
  assert.equal(workspaceImpact(g, g.events.links[0].to).rows.length, 0);
  assert.equal(
    trace(g.nodes.find((n) => n.name === "publishReturns").id).destinations[0]
      .reason,
    "No subscription detected",
  );
});
test("preserves multiple consumers without mixing same-named queues and topics", () => {
  const g = graph(
    kafka + "p.send({topic:'one',messages:[{value:'private-value'}]})",
    kafka +
      "c.subscribe({topics:['one','two']});c.run({eachBatch:async ()=>{}})",
    kafka + "c.subscribe({topic:'one'});c.run({async eachMessage(){}})",
    amqp + "ch.consume('one',()=>{});",
  );
  assert.equal(g.events.groups.length, 3);
  assert.deepEqual(
    g.events.links.map((e) => g.nodes[e.to].repo.name),
    ["test/1", "test/2"],
  );
  assert.ok(!JSON.stringify(g.events).includes("private-"));
});
test("conflicting run handlers and unbound callbacks leave explicit gaps", () => {
  for (const run of [
    "c.run({eachMessage:unknown})",
    "c.run({eachMessage:()=>{}});c.run({eachBatch:()=>{}})",
    "const d=k.consumer();d.run({eachMessage:()=>{}})",
  ]) {
    const g = graph(
      kafka + "p.send({topic:'one'});c.subscribe({topic:'one'});" + run,
    );
    assert.equal(g.events.links.length, 0);
    assert.equal(g.events.gaps[0].reason, "Unresolved consumer handler");
  }
});
test("abstains on shadowed clients, dynamic topics, option overrides and other libraries", () => {
  const m = scan(
    kafka +
      `function f(p){p.send({topic:"wrong"})}
 p.send({topic:name});p.send({topic:"wrong",...opts});p.send({topic:'one',topic:'two'});p.send({topic:'https://bad'});`,
  );
  assert.equal(m.events.sites.length, 0);
  assert.equal(m.events.skipped, 4);
  assert.equal(
    scan(kafka.replace("kafkajs", "other") + "p.send({topic:'wrong'})").events
      .sites.length,
    0,
  );
  assert.equal(
    scan(amqp.replace("amqplib", "other") + "ch.consume('one',()=>{})").events
      .sites.length,
    0,
  );
});
test("only direct and default exchange publishing can match the queue", () => {
  const g = graph(
    amqp +
      "ch.publish('named','in',buf);ch.publish('','in',buf);ch.sendToQueue('in',buf);",
    amqp + "ch.consume('in',function receive(){});",
  );
  assert.equal(g.events.links.length, 2);
  assert.equal(g.events.skipped, 1);
  assert.ok(g.events.links.every((e) => g.nodes[e.to].name === "receive"));
});
test("shorthand Kafka handlers follow the local value declaration", () => {
  const m = scan(
    kafka +
      "function eachMessage(){} c.subscribe({topic:'one'});c.run({eachMessage})",
  );
  assert.equal(m.nodes[m.events.sites[0].target]?.name, "eachMessage");
});
