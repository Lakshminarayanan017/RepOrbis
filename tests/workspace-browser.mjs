import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { extract } from "../apps/worker/code-map.mjs";

import { sources, results, edges } from "../apps/worker/shop-example.mjs";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--disable-background-networking"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1460, height: 980 },
  });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let state = "ok";
  await page.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== "http://127.0.0.1:4317") return route.abort();
    if (u.pathname === "/account/session")
      return route.fulfill({ json: { available: {}, user: null } });
    if (u.pathname === "/account/public-analysis")
      return route.fulfill({ json: { results, edges } });
    if (u.pathname === "/account/discovery") {
      const { url, sha } = route.request().postDataJSON();
      const item = results.find((r) => url.endsWith("/" + r.name));
      assert.equal(sha, item.sha);
      if (state === "denied" && item.packageName === "storefront")
        return route.fulfill({ status: 403 });
      const map = {
        ...extract([{ path: "index.js", text: sources[item.packageName] }]),
        failed: [],
        skipped: { limit: 0 },
        pins: {
          payments: state === "conflict" ? "1.0.0" : "1.2.0",
          checkout: "1.2.0",
        },
      };
      return route.fulfill({
        json: {
          name: item.name,
          sha: state === "drift" ? "f".repeat(40) : sha,
          map,
        },
      });
    }
    const path = u.pathname === "/account" ? "/index.html" : u.pathname;
    return route.fulfill({
      body: readFileSync("apps/web/dist" + path),
      contentType: path.endsWith(".js")
        ? "text/javascript"
        : path.endsWith(".css")
          ? "text/css"
          : path.endsWith(".html")
            ? "text/html"
            : "font/woff2",
    });
  });
  await page.goto("http://127.0.0.1:4317/account#workspace-example");
  await page.getByText("Candidate path · 2 steps").waitFor();
  assert.equal(await page.locator(".wsSnippet code").count(), 3);
  assert.equal(await page.locator("dialog a").count(), 0);
  await page.getByRole("button", { name: "Close example" }).click();
  await page
    .getByLabel("Public repository URLs")
    .fill(results.map((r) => "https://github.com/" + r.name).join("\n"));
  await page.getByText(/Analyze public repos/).click();
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Workspace").click();
  await button("Build workspace graph").click();
  await page.getByLabel("Search workspace callers").fill("buyNow");
  await button("shop/storefront / buyNow · 2 hops").click();
  await page.getByText("Candidate path · 2 steps").waitFor();
  const links = page.locator(".workspace .evidenceCard a");
  assert.equal(await links.count(), 4);
  assert.ok(
    (await links.first().getAttribute("href")).endsWith(
      results[1].sha + "/index.js#L2",
    ),
  );
  assert.ok(
    (await links.nth(3).getAttribute("href")).endsWith(
      results[2].sha + "/package-lock.json#L1",
    ),
  );
  await page.evaluate(() => document.fonts.ready);
  if (process.env.RO_WORKSPACE_PREVIEW)
    await page.screenshot({ path: process.env.RO_WORKSPACE_PREVIEW });
  await page.getByLabel("Search workspace callers").fill("submitOrder");
  await button("Further").click();
  await page.getByText("Candidate path · 3 steps").waitFor();
  await button("Earlier").click();
  state = "conflict";
  await button("Recheck workspace").click();
  await page.getByText("2 lock conflicts").waitFor();
  assert.equal(
    await page
      .locator(".workspace .wsNode")
      .filter({ hasText: "charge" })
      .count(),
    0,
  );
  state = "denied";
  await button("Recheck workspace").click();
  await page.getByText(/Unable to recheck shop/).waitFor();
  assert.equal(await page.locator(".wsNode").count(), 0);
  state = "drift";
  await button("Build workspace graph").click();
  await page.getByText(/Unexpected revision/).waitFor();
  assert.equal(await page.locator(".wsNode").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "Workspace browser passed two boundaries, deep paths, lock conflict, access denial and revision mismatch",
  );
} finally {
  await browser.close();
}
