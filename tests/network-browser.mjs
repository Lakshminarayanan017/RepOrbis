import { demo } from "../apps/api/main.ts";
import { routeDemo } from "./route-demo.mjs";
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
  page.setDefaultTimeout(12000);
  await routeDemo(page, app);
  await page.goto("http://127.0.0.1:4317/account#network-example");
  await page.locator(".netPlane canvas").waitFor();
  await page.evaluate(() => document.fonts.ready);
  const evidence = page.getByLabel("Network evidence");
  console.log(await evidence.locator("h2").innerText());
  await evidence.getByText(/32 HTTP candidates/).waitFor();
  const button = (name) => page.getByRole("button", { name, exact: true });
  if (process.env.RO_NETWORK_PREVIEW)
    await page.screenshot({ path: process.env.RO_NETWORK_PREVIEW });
  await page.getByLabel("Network connections").selectOption("HTTP candidates");
  // Checkout and subscriptions share eight of the same payment endpoints.
  await evidence.getByText("56 nodes · 32 links").waitFor();
  await button("Zoom in network").click();
  await page.getByText("125%", { exact: true }).waitFor();
  await button("Fit network").click();
  await page.getByText("100%", { exact: true }).waitFor();
  const finder = page.getByLabel("Search network");
  await finder.fill("sendPrepareCart");
  await finder.press("Enter");
  await evidence.getByText("sendPrepareCart", { exact: true }).waitFor();
  await evidence
    .getByRole("button", { name: /POST \/api\/payments\/authorizeCard/ })
    .click();
  await evidence
    .getByText("POST /api/payments/authorizeCard", { exact: true })
    .waitFor();
  await button("Impact paths").click();
  await page.getByText("Candidate path · 2 steps").waitFor();
  await button("Network overview").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".netPlane canvas").waitFor();
  assert.ok(
    await page
      .locator("dialog")
      .evaluate((d) => d.scrollWidth <= d.clientWidth),
  );
  assert.deepEqual(errors, []);
  console.log("Network browser passed");
} finally {
  await browser.close();
  await app.close();
}
