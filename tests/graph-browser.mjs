import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--disable-background-networking"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(5000);
  const names = [
    "shop/storefront",
    "shop/checkout",
    "shop/payments",
    "shop/receipts",
    "shop/catalog",
    "lab/archive",
  ];
  const edges = [
    [0, 1],
    [0, 4],
    [1, 2],
    [1, 3],
    [4, 3],
  ].map(([a, b]) => ({
    from: names[a],
    to: names[b],
    pkg: names[b].split("/")[1],
    ambiguous: false,
  }));
  const results = names.map((name, i) => ({
    name,
    sha: String(i + 1).repeat(40),
    status: i === 5 ? "No root package.json" : "Root manifest read",
    language: i === 5 ? "Python" : "TypeScript",
    packageName: name.split("/")[1],
    dependencies: edges.filter((e) => e.from === name).map((e) => e.pkg),
  }));
  await page.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== "http://127.0.0.1:4317") return route.abort();
    if (u.pathname === "/account/session")
      return route.fulfill({ json: { available: {}, user: null } });
    if (u.pathname === "/account/public-analysis")
      return route.fulfill({ json: { results, edges } });
    const path = u.pathname === "/account" ? "/index.html" : u.pathname;
    return route.fulfill({
      body: readFileSync("apps/web/dist" + path),
      contentType: path.endsWith(".html")
        ? "text/html"
        : path.endsWith(".js")
          ? "text/javascript"
          : path.endsWith(".css")
            ? "text/css"
            : "font/woff2",
    });
  });
  await page.goto("http://127.0.0.1:4317/account");
  await page
    .getByLabel("Public repository URLs")
    .fill(names.map((n) => "https://github.com/" + n).join("\n"));
  await page.getByText(/Analyze public repos/).click();
  const nodes = page.locator("[data-repo]");
  await nodes.first().waitFor();
  assert.equal(await nodes.count(), 6);
  await page.locator('[data-repo="shop/checkout"]').click();
  await page.getByText("Direct connections · 3").waitFor();
  assert.equal(await page.locator(".evidenceCard a").count(), 6);
  await page.evaluate(() => document.fonts.ready);
  if (process.env.RO_PREVIEW)
    await page.screenshot({ path: process.env.RO_PREVIEW });
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Connected only").click();
  assert.equal(await nodes.count(), 4);
  await button("Connected only").click();
  await button("Zoom in").click();
  await button("Fit").click();
  const field = page.getByLabel("Find repository");
  await field.fill("payments");
  await field.press("Enter");
  await page.getByText("Possible impact · 2").waitFor();
  await button("List").click();
  assert.equal(await page.locator(".repoList button").count(), 1);
  await page.setViewportSize({ width: 390, height: 840 });
  await field.fill("");
  await page.locator(".repoList button").last().click();
  await page.locator("aside h2").getByText("lab/archive").waitFor();
  assert.ok(
    await page
      .locator("dialog")
      .evaluate((d) => d.scrollWidth <= d.clientWidth),
  );
  await page.keyboard.press("Escape");
  await button("Open repository graph").click();
  await button("Close ×").click();
  assert.deepEqual(errors, []);
  console.log(
    "Browser passed graph selection, evidence, filtering, keyboard, mobile and reopen",
  );
} finally {
  await browser.close();
}
