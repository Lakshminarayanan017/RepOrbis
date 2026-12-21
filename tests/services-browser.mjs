import { routeDemo } from "./route-demo.mjs";
import { demo } from "../apps/api/main.ts";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const app = demo(4317);
try {
  const page = await browser.newPage({
    viewport: { width: 1460, height: 980 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(15000);
  await routeDemo(page, app);
  await page.goto("http://127.0.0.1:4317/account#services-example");
  const stats = page.locator(".svcStats button");
  await stats.first().waitFor();
  assert.deepEqual(await stats.locator("strong").allTextContents(), [
    "31",
    "1",
    "1",
    "0",
  ]);
  const proof = page.getByLabel("Operation evidence");
  const details = await proof.innerText();
  for (const part of [
    "Possible consumers · 2",
    "READ · payment.findMany",
    "WRITE · auditEvent.create",
  ])
    assert.ok(details.includes(part), details);
  assert.equal(await proof.locator("a").count(), 0);
  await page.evaluate(() => document.fonts.ready);
  if (process.env.RO_SERVICE_PREVIEW)
    await page.screenshot({ path: process.env.RO_SERVICE_PREVIEW });
  const items = page.locator(".svcItem");
  assert.equal(await items.count(), 30);
  const pager = page.locator(".svcPager");
  await pager.getByText("Next").click();
  assert.equal(await items.count(), 3);
  assert.equal(await pager.getByText("Next").isDisabled(), true);
  await stats.nth(3).click();
  assert.equal(await items.count(), 0);
  assert.match(await proof.innerText(), /Choose an operation/);
  await stats.nth(1).click();
  assert.match(await items.innerText(), /voidPayment/);
  await stats.nth(2).click();
  assert.match(await items.innerText(), /requestRefund/);
  await stats.nth(2).click();
  await page.getByLabel("API service").selectOption({ index: 1 });
  // Payments declares eight paired operations plus the contract-only voidPayment.
  assert.equal(await items.count(), 9);
  assert.equal(await items.filter({ hasText: "voidPayment" }).count(), 1);
  await page.getByLabel("API service").selectOption({ index: 0 });
  await page.getByLabel("Find API operation").fill("authorizeCard");
  assert.equal(await items.count(), 1);
  await page.setViewportSize({ width: 390, height: 844 });
  await items.first().click();
  assert.ok(
    await page
      .locator(".serviceView")
      .evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth + 1 &&
          el.getBoundingClientRect().right <= innerWidth,
      ),
  );
  assert.deepEqual(errors, []);
  console.log("Services evidence, filters, search and mobile layout passed");
} finally {
  await browser.close();
  await app.close();
}
