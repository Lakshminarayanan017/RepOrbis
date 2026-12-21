// Opt-in end-to-end check against the local server, using anonymous public GitHub access.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--disable-background-networking"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1550, height: 1000 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const origin = "http://127.0.0.1:4317";
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort(),
  );
  await page.goto(origin + "/account");
  await page
    .getByLabel("Public repository URLs")
    .fill(
      "https://github.com/expressjs/express\nhttps://github.com/jshttp/accepts",
    );
  const review = page.waitForResponse(
    (r) => r.url() === origin + "/account/public-analysis",
    { timeout: 55000 },
  );
  await page.getByText(/Analyze public repos/).click();
  const analyzed = await review;
  assert.equal(
    analyzed.status(),
    200,
    "Public review failed with HTTP " + analyzed.status(),
  );
  const { results } = await analyzed.json();
  for (const repo of results)
    assert.ok(repo.sha, repo.name + " · " + repo.status);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const result = page.waitForResponse(
    (r) => r.url() === origin + "/account/discovery",
    { timeout: 150000 },
  );
  await button("Code graph").click();
  const response = await result;
  assert.equal(response.status(), 200);
  const { map, name, sha, scan } = await response.json();
  assert.equal(name, "expressjs/express");
  const counts = {};
  for (const e of map.edges) counts[e.kind] = (counts[e.kind] ?? 0) + 1;
  console.log({
    sha,
    scan,
    nodes: map.nodes.length,
    edges: map.edges.length,
    counts,
    callbacks: map.nodes.filter((n) => n.kind === "callback").length,
    omitted: map.omitted,
    unresolvedCalls: map.unresolvedCalls,
    unresolvedImports: map.unresolvedImports,
    scopes: map.scopes,
    routes: map.nodes.filter((n) => n.kind === "route").length,
    accepts: map.packages.filter((p) => p.pkg === "accepts"),
  });
  assert.equal(
    Object.values(map.reasons).reduce((n, r) => n + r.count, 0),
    map.unresolvedCalls,
  );
  await page.getByLabel("Search code nodes").waitFor();
  const layout = page.getByLabel("Graph layout");
  assert.equal(await layout.inputValue(), "Folders");
  assert.ok((await page.locator(".folderRegion").count()) >= 3);
  if (process.env.RO_FOLDER_PREVIEW)
    await page.screenshot({ path: process.env.RO_FOLDER_PREVIEW });
  await layout.selectOption("lib/");
  assert.ok(
    await page
      .locator(".codePlane svg > g")
      .getAttribute("transform")
      .then((t) => !t.endsWith("scale(1)")),
  );
  await button("Reset view").click();
  await page.locator(".pkgLinks summary").click();
  await page.locator(".pkgLinks a[href*='jshttp/accepts/blob/']").waitFor();
  if (process.env.RO_LINK_PREVIEW) {
    await page.locator(".pkgLinks").scrollIntoViewIfNeeded();
    await page.screenshot({ path: process.env.RO_LINK_PREVIEW });
  }
  await page.locator(".pkgLinks summary").click();
  await page.getByLabel("Relationship type").selectOption("Express routes");
  await page
    .getByText(
      "Express routes · " +
        (counts["route candidate"] + counts["handler candidate"]) +
        " matching links",
      { exact: true },
    )
    .waitFor();
  await page.getByLabel("Relationship type").selectOption("All links");
  const group = button("Group by file");
  if ((await group.getAttribute("aria-pressed")) === "true")
    await group.click();
  await page.waitForFunction(
    (n) => document.querySelectorAll(".codeDot").length === n,
    map.nodes.length,
  );
  await page.evaluate(() => document.fonts.ready);
  if (process.env.RO_CODE_PREVIEW)
    await page.screenshot({ path: process.env.RO_CODE_PREVIEW });
  await page.getByLabel("Relationship type").selectOption("Callbacks");
  await page
    .getByText(
      "Callbacks · " +
        map.nodes.filter((n) => n.kind === "callback").length +
        " matching links",
      { exact: true },
    )
    .waitFor();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
