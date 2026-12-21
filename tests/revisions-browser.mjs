import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { demo } from "../apps/api/main.ts";
import { routeDemo } from "./route-demo.mjs";
import { publicFixture, urls, origin } from "./public-fixture.mjs";
import { go } from "./typed-fixture.mjs";
const versions = {},
  provider = { ...go },
  api = publicFixture(
    [
      {
        "client.js": "export function fetchOrder(){return fetch('/orders/42')}",
      },
      provider,
    ],
    "Go",
    versions,
  );
const web = demo(4317),
  browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 850 },
  });
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await routeDemo(page, {
    inject: (r) =>
      (["/account/discovery", "/account/public-analysis"].includes(r.url)
        ? api
        : web
      ).inject(r),
  });
  await page.goto(origin + "/account");
  await page.getByLabel("Public repository URLs").fill(urls.join("\n"));
  await page.getByText(/Analyze public repos/).click();
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Workspace");
  await click("Build workspace graph");
  await click("Ask RepOrbis");
  await page.getByLabel("Find a symbol").fill("findByCode");
  await click("What breaks if removed?");
  const answers = page.getByRole("region", { name: "Ask RepOrbis" });
  await answers.getByText(/4 cited results/).waitFor();
  assert.match(await answers.innerText(), /fetchOrder/);
  assert.ok(
    (
      await answers
        .locator("a")
        .evaluateAll((links) => links.map((l) => l.href))
    ).includes(urls[0] + "/blob/" + "1".repeat(40) + "/client.js#L1"),
  );
  await page
    .getByLabel("Question", { exact: true })
    .fill("Is this deployed in production?");
  await click("Ask");
  await answers.getByText(/Question not recognized/).waitFor();
  assert.equal(await answers.locator("a").count(), 0);
  await click("Breaking changes");
  const changes = page.getByRole("region", { name: "Breaking change impact" });
  await changes.getByText(/1 possible dependent site/).waitFor();
  versions[1] = 3;
  provider["orders.go"] = go["orders.go"].replace("/orders/", "/purchases/");
  await click("Sync latest");
  await changes
    .getByText(/1 updated repository .* 1 cached graph .* 1 reused blob/)
    .waitFor();
  assert.match(await changes.innerText(), /Missing from scan.*orders/);
  assert.match(await changes.innerText(), /fetchOrder/);
  assert.ok(
    (await changes.locator("a").first().getAttribute("href")).includes(
      "2".repeat(40),
    ),
  );
  await click("Preview removal");
  assert.match(await changes.innerText(), /purchases/);
  assert.ok(
    (await changes.locator("a").first().getAttribute("href")).includes(
      "3".repeat(40),
    ),
  );
  await click("Last sync");
  if (process.env.RO_CHANGE_PREVIEW) {
    await changes.locator("article").last().scrollIntoViewIfNeeded();
    await page.screenshot({ path: process.env.RO_CHANGE_PREVIEW });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.fonts.ready);
  const overflow = await changes.evaluate((el) => [
    el.clientWidth,
    el.scrollWidth,
    ...[...el.querySelectorAll("*")]
      .filter(
        (n) =>
          n.getBoundingClientRect().right > el.getBoundingClientRect().right,
      )
      .map((n) => n.tagName + " " + n.className + " " + n.clientWidth),
  ]);
  assert.ok(overflow[1] <= overflow[0] + 1, JSON.stringify(overflow));
  await click("Sync latest");
  await changes
    .getByText(/0 updated repositories .* 2 cached graphs/)
    .waitFor();
  await changes.getByText(/No matching changes/).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Cited answers, abstention, removal preview, changed and unchanged sync, pinned evidence and mobile passed",
  );
} finally {
  await browser.close();
  await api.close();
  await web.close();
}
