import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { demo } from "../apps/api/main.ts";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { refresh } from "../apps/worker/scheduler.ts";
import { createStore } from "../packages/core/store.ts";
const dir = mkdtempSync(join(tmpdir(), "reporbis-browser-"));
const file = join(dir, "browser.sqlite");
await refresh(file);
const db = createStore(file);
const app = demo(4317, db);
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--disable-background-networking"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 920 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.setDefaultTimeout(6000);
  await page.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== "http://127.0.0.1:4317") return route.abort();
    const result = await app.inject({
      method: req.method(),
      url: url.pathname + url.search,
      headers: { ...req.headers(), host: url.host },
      payload: req.postData() ?? undefined,
    });
    await route.fulfill({
      status: result.statusCode,
      headers: result.headers,
      body: result.rawPayload,
    });
  });
  await page.goto("http://127.0.0.1:4317");
  await page.waitForSelector("h1");
  assert.equal(await page.locator(".node").count(), 3);
  if (process.env.RO_PREVIEW)
    await page.screenshot({ path: process.env.RO_PREVIEW, fullPage: true });
  await page.getByText("Findings", { exact: true }).click();
  assert.equal(await page.locator("tbody tr").count(), 2);
  await page.getByText("src/checkout.ts", { exact: true }).click();
  assert.match(await page.locator("pre").innerText(), /legacy/);
  await page.getByText(/Unresolved reference/).click();
  assert.match(await page.locator(".highlight").innerText(), /legacy/);
  await page.getByText("Investigate", { exact: false }).first().click();
  await page.getByText("decoy / Payment.amount_cents").click();
  await page.getByText(/No confirmed consumer/).waitFor();
  for (const mode of ["edited", "unbound", "baseline"]) {
    await page.locator("select").selectOption(mode);
    await page.waitForSelector("h1");
    assert.equal(
      await page.locator("tbody tr").count(),
      mode === "baseline" ? 2 : 0,
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByText("Graph", { exact: true }).click();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  const lease = db.claim("demo", "baseline", "pending", 30000, true);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.getByText(/Showing the last published/).waitFor();
  db.release(lease, "failed");
  await page.reload();
  await page.getByText(/Showing the last published/).waitFor();
  assert.equal(await page.locator(".node").count(), 3);
  assert.deepEqual(errors, []);
  console.log(
    "Browser passed: graph, table, evidence, decoy, profile changes, mobile width",
  );
} finally {
  await browser.close();
  await app.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
}
