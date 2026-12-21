import { routeDemo } from "./route-demo.mjs";
import { demo } from "../apps/api/main.ts";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const app = demo(4317);
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(15000);
  await routeDemo(p, app);
  await p.goto("http://127.0.0.1:4317/account#events-example");
  const button = (name) => p.getByRole("button", { name, exact: true });
  const proof = p.getByLabel("Event evidence");
  await button("Trace publishOrder").waitFor();
  assert.match(await proof.innerText(), /orders.run/);
  await p.evaluate(() => document.fonts.ready);
  assert.ok(
    (await p.getByLabel("Find event channel").boundingBox()).height <= 48,
  );
  if (process.env.RO_EVENTS_PREVIEW)
    await p.screenshot({ path: process.env.RO_EVENTS_PREVIEW });
  await button("Trace publishOrder").click();
  const flow = p.getByLabel("Flow evidence");
  const path = await flow.innerText();
  for (const text of [
    "Kafka candidate",
    "RabbitMQ candidate",
    "auditEvent.create",
    "orders.created",
    "receipts.ready",
  ])
    assert.ok(path.includes(text), path);
  await p.getByLabel("Include candidate links").uncheck();
  assert.equal(await flow.locator("li").count(), 0);
  await button("Back to events").click();
  await button("RabbitMQ").click();
  assert.match(await proof.innerText(), /saveReceipt/);
  await button("All").click();
  await p.getByLabel("Find event channel").fill("returned");
  assert.match(await proof.innerText(), /No subscription detected/);
  await p.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await p
      .locator(".eventView")
      .evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth + 1 &&
          el.getBoundingClientRect().right <= innerWidth,
      ),
  );
  await button("All services").click();
  await button("Events").click();
  await button("Trace publishOrder").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Event channel evidence, both broker hops, filtering, gaps and mobile passed",
  );
} finally {
  await browser.close();
  await app.close();
}
