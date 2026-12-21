import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { demo } from "../apps/api/main.ts";
import { routeDemo } from "./route-demo.mjs";
import { origin, urls } from "./public-fixture.mjs";
export async function verifyLanguage({
  api,
  file,
  method,
  count,
  language,
  target,
  labels,
  source,
  preview,
}) {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const web = demo(4317);
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(45000);
    await routeDemo(page, {
      inject: (req) =>
        (["/account/public-analysis", "/account/discovery"].includes(req.url)
          ? api
          : web
        ).inject(req),
    });
    await page.goto(origin + "/account");
    await page.getByLabel("Public repository URLs").fill(urls.join("\n"));
    await page.getByText(/Analyze public repos/).click();
    await page.locator('[data-repo="example/orders"]').click();
    const button = (name) => page.getByRole("button", { name, exact: true });
    await button("Files").click();
    await page.getByRole("button", { name: file }).first().click();
    await page.getByText(method, { exact: true }).waitFor();
    const result = page.waitForResponse(
      (r) =>
        r.url() === origin + "/account/discovery" &&
        r.request().postDataJSON().graph,
    );
    await button("Code graph").click();
    const response = await result;
    assert.equal(response.status(), 200);
    assert.equal(
      (await response.json()).map[language.toLowerCase() + "Files"],
      count,
    );
    await page.getByLabel("Relationship type").selectOption("HTTP routes");
    await page.getByText(/HTTP routes .* 2 matching links/).waitFor();
    await button("Workspace").click();
    await button("Build workspace graph").click();
    await page.getByText(/Candidate links .* 1 HTTP/).waitFor();
    await button("Services").click();
    const proof = page.getByLabel("Operation evidence");
    assert.match(await proof.innerText(), /Possible consumers .* 1/);
    await button("Request flows").click();
    await page
      .getByPlaceholder("Search name, repository or file")
      .fill("fetchOrder");
    await page.getByLabel("Filter destinations").fill(target);
    const flow = page.getByLabel("Flow evidence");
    const content = await flow.innerText();
    for (const label of labels) assert.ok(content.includes(label), content);
    assert.ok(
      (
        await flow.locator("a").evaluateAll((links) => links.map((a) => a.href))
      ).includes(urls[1] + "/blob/" + "2".repeat(40) + source),
    );
    await page.evaluate(() => document.fonts.ready);
    if (preview) await page.screenshot({ path: preview });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(
      await page
        .locator(".flowView")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    assert.deepEqual(errors, []);
    console.log(
      language +
        " outline, route, mixed-language flow, pinned evidence and mobile passed",
    );
  } finally {
    await browser.close();
    await api.close();
    await web.close();
  }
}
