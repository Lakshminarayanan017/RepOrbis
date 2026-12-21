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
  await p.goto("http://127.0.0.1:4317/account#services-example");
  const button = (name) => p.getByRole("button", { name, exact: true });
  await button("Data models").click();
  const evidence = p.getByLabel("Model evidence");
  assert.match(await evidence.innerText(), /payment.findMany/);
  await button("AuditEvent[]").click();
  assert.match(await evidence.innerText(), /auditEvent.create/);
  assert.equal(
    await evidence.getByRole("button", { name: /shop\// }).count(),
    3,
  );
  await p.evaluate(() => document.fonts.ready);
  if (process.env.RO_MODELS_PREVIEW)
    await p.screenshot({ path: process.env.RO_MODELS_PREVIEW });
  await button("Trace logAuthorizeCard").click();
  await p.getByLabel("Flow evidence").waitFor();
  await button("Back to models").click();
  assert.equal(await evidence.locator("h2").innerText(), "AuditEvent");
  await p.getByLabel("Find data model").fill("shop/checkout");
  assert.equal(await p.locator(".flowList button").count(), 2);
  await p.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await p
      .locator(".modelView")
      .evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth + 1 &&
          el.getBoundingClientRect().right <= innerWidth,
      ),
  );
  await button("All services").click();
  await button("Data models").waitFor();
  assert.deepEqual(errors, []);
  console.log("Model access, relations, trace, search and mobile passed");
} finally {
  await browser.close();
  await app.close();
}
