import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { demo } from "../apps/api/main.ts";
import { routeDemo } from "./route-demo.mjs";
import { origin, publicFixture, urls } from "./public-fixture.mjs";
const provider = {
  "package.json": JSON.stringify({
    name: "orders",
    workspaces: ["apps/*", "!apps/legacy"],
  }),
  "apps/checkout/package.json": JSON.stringify({
    name: "@example/checkout",
    dependencies: { fastify: "*" },
  }),
  "apps/checkout/checkout.ts": "export function checkout(){}",
  "apps/legacy/package.json": "{}",
  "apps/legacy/old.ts": "export function old(){}",
  "backend/go.work": "go 1.22\nuse ./payments",
  "backend/payments/go.mod": "module payments",
  "backend/payments/main.go": "package main\nfunc main(){}",
};
const api = publicFixture([{}, provider], "TypeScript"),
  web = demo(4317);
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1380, height: 920 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await routeDemo(page, {
    inject: (r) =>
      (r.url.startsWith("/account/public-analysis") ||
      r.url.startsWith("/account/discovery")
        ? api
        : web
      ).inject(r),
  });
  await page.goto(origin + "/account");
  await page.getByLabel("Public repository URLs").fill(urls.join("\n"));
  await page.getByText(/Analyze public repos/).click();
  await page.locator('[data-repo="example/orders"]').click();
  await page.getByRole("button", { name: "Files", exact: true }).click();
  const roots = page.locator(".projectRoots");
  await roots.locator("summary").click();
  await roots.getByText(/2 declared workspace members/).waitFor();
  const target = roots.getByRole("button", { name: /@example\/checkout/ });
  assert.match(await target.innerText(), /Fastify/);
  assert.match(await target.innerText(), /Member of package.json/);
  assert.doesNotMatch(
    await roots.getByRole("button", { name: /apps\/legacy/ }).innerText(),
    /Member of/,
  );
  await target.click();
  await page.getByText("2 matching files").waitFor();
  await page.getByRole("button", { name: /checkout\.ts/ }).click();
  await page.getByText("checkout", { exact: true }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  if (process.env.RO_ROOTS_PREVIEW)
    await page.screenshot({ path: process.env.RO_ROOTS_PREVIEW });
  await page.getByRole("button", { name: /Clear folder filter/ }).click();
  await page.getByText("8 matching files").waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await page
      .locator(".filesView")
      .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
  );
  assert.deepEqual(errors, []);
  console.log(
    "Declared roots, exclusions, filtering, source outline and mobile layout passed",
  );
} finally {
  await browser.close();
  await api.close();
  await web.close();
}
