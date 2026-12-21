import { routeDemo } from "./route-demo.mjs";
import { demo } from "../apps/api/main.ts";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const app = demo(4317);
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(12000);
  await routeDemo(page, app);
  await page.goto("http://127.0.0.1:4317/account#flow-example");
  const flow = page.locator(".flowView"),
    proof = page.getByLabel("Flow evidence");
  await flow.getByText(/32 nodes .* 4 repositories/).waitFor();
  await flow.getByRole("button", { name: /payment.findMany/ }).click();
  assert.match(await proof.innerText(), /10 links .* 5 candidates/);
  assert.equal(await proof.locator("li").count(), 12);
  await proof.locator("li").nth(2).locator("summary").first().click();
  assert.match(await proof.innerText(), /fetch.*checkout\/prepareCart/);
  await page.evaluate(() => document.fonts.ready);
  if (process.env.RO_FLOW_PREVIEW)
    await page.screenshot({ path: process.env.RO_FLOW_PREVIEW });
  await page.getByLabel("Include candidate links").uncheck();
  await flow.getByText("1 candidate link hidden.").waitFor();
  assert.equal(await proof.locator("li").count(), 0);
  await page.getByLabel("Include candidate links").check();
  await page.getByPlaceholder("Search name, repository or file").fill("buyNow");
  await page.getByLabel("Filter destinations").fill("charge");
  assert.match(await proof.innerText(), /call candidate .* checkout/);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await flow.evaluate(
      (el) =>
        el.scrollWidth <= el.clientWidth + 1 &&
        el.getBoundingClientRect().right <= innerWidth,
    ),
  );
  await page.getByRole("button", { name: "All services" }).click();
  await page.getByRole("button", { name: "Trace this route" }).click();
  assert.match(
    await page.locator(".flowView option:checked").innerText(),
    /authorizeCard/,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Flow evidence, filters, package links, mobile layout and service entry passed",
  );
} finally {
  await browser.close();
  await app.close();
}
