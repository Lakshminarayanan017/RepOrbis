import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import { posix } from "node:path";
import assert from "node:assert/strict";
import { extract } from "../apps/worker/code-map.mjs";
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
    compatibility: b === 2 ? "compatible" : "unknown",
  }));
  const results = names.map((name, i) => ({
    name,
    sha: String(i + 1).repeat(40),
    status: i === 5 ? "No root package.json" : "Root manifest read",
    language: i === 5 ? "Python" : "TypeScript",
    evidence: {
      version: "1.4.0",
      ranges: { payments: "^1.2.0" },
      entry: "src/payments.ts",
    },
    packageName: name.split("/")[1],
    dependencies: edges.filter((e) => e.from === name).map((e) => e.pkg),
  }));
  let denyProvider = false;
  await page.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== "http://127.0.0.1:4317") return route.abort();
    if (u.pathname === "/account/session")
      return route.fulfill({ json: { available: {}, user: null } });
    if (u.pathname === "/account/public-analysis")
      return route.fulfill({ json: { results, edges } });
    if (u.pathname === "/account/discovery") {
      if (route.request().postDataJSON().graph) {
        const files = Array.from({ length: 24 }, (_, i) => ({
          path:
            ["src/", "services/", "adapters/", "jobs/"][Math.floor(i / 6)] +
            [
              "checkout",
              "payments",
              "cart",
              "catalog",
              "users",
              "tax",
              "auth",
              "orders",
              "returns",
              "receipt",
              "delivery",
              "profile",
              "item",
              "store",
              "session",
              "address",
              "region",
              "billing",
              "audit",
              "cache",
              "currency",
              "invoice",
              "ledger",
              "queue",
            ][i] +
            ".ts",
          text:
            "export function run" +
            i +
            "(){external()}\n" +
            Array.from(
              { length: 4 },
              (_, j) => "function task" + j + "(){run" + i + "()}",
            ).join("\n") +
            "\nexport class Service" +
            i +
            " { submit(){run" +
            i +
            "()} }\nexport interface Order" +
            i +
            " {}",
        }));
        files.forEach(
          (f, i) =>
            (f.text +=
              "\nimport {run" +
              ((i + 1) % 24) +
              "} from '" +
              posix
                .relative(
                  posix.dirname(f.path),
                  files[(i + 1) % 24].path.slice(0, -3),
                )
                .replace(/^(?!\.)/, "./") +
              "';\nexport function dispatch" +
              i +
              "(){run" +
              ((i + 1) % 24) +
              "()}"),
        );
        if (route.request().postDataJSON().url.endsWith("shop/payments")) {
          if (denyProvider) return route.fulfill({ status: 403 });
          files[1].text += "\nexports.charge=run1";
        } else {
          files[0].text += '\nconst pay=require("payments");pay.charge()';
        }
        return route.fulfill({
          json: {
            name: route
              .request()
              .postDataJSON()
              .url.slice("https://github.com/".length),
            sha: route.request().postDataJSON().sha,
            scan: {
              hit: !route.request().postDataJSON().clean,
              persistent: true,
              reused: 0,
            },
            map: {
              ...extract(files),
              eligible: 24,
              unscanned: 0,
              failed: [],
              oversized: 0,
              skipped: { limit: 0, unsafe: 0, excluded: 0 },
              truncated: false,
            },
          },
        });
      }
      const { url, sha, path } = route.request().postDataJSON();
      const base = { name: url.replace("https://github.com/", ""), sha, path };
      return route.fulfill({
        json: path
          ? {
              ...base,
              symbols: [{ name: "checkout", kind: "Function", line: 8 }],
              imports: [
                { specifier: "./pay", line: 1, candidates: ["src/pay.ts"] },
              ],
            }
          : {
              ...base,
              files: ["src/order.ts", "src/pay.ts"].map((path) => ({
                path,
                size: 140,
                language: "TypeScript",
                readable: true,
              })),
              skipped: { limit: 0, excluded: 4, unsafe: 1 },
              truncated: true,
            },
      });
    }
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
  await button("Code graph").click();
  const finder = page.getByLabel("Search code nodes");
  await finder.waitFor({ timeout: 15000 });
  assert.equal(await page.locator(".codeDot").count(), 240);
  const layout = page.getByLabel("Graph layout");
  await layout.selectOption("Folders");
  assert.equal(await page.locator(".folderRegion").count(), 4);
  if (process.env.RO_FOLDER_PREVIEW)
    await page.screenshot({ path: process.env.RO_FOLDER_PREVIEW });
  await layout.selectOption("src/");
  assert.ok(
    !(
      await page.locator(".codePlane svg > g").getAttribute("transform")
    ).endsWith("scale(1)"),
  );
  assert.equal(await page.locator(".codeDot").count(), 240);
  await layout.selectOption("Network");
  assert.equal(await page.locator(".folderRegion").count(), 0);
  await button("Group by file").click();
  assert.equal(await page.locator(".codeDot").count(), 33);
  await button("Group by file").click();
  await page.getByText("Unresolved calls · 25", { exact: true }).click();
  await page.getByText("Unbound identifier · 24").waitFor();
  await page.getByText("Unresolved calls · 25", { exact: true }).click();
  await page.getByText(/Reopened verified graph/).waitFor();
  await button("Rebuild from source").click();
  await page.getByText(/Fresh scan/).waitFor({ timeout: 15000 });
  await page.getByText("Cross-repository evidence · 1 site").click();
  assert.ok(
    (await page.locator(".pkgLinks a").first().getAttribute("href")).endsWith(
      "/" + results[1].sha + "/package.json",
    ),
  );
  assert.ok(
    (await page.locator(".pkgLinks a").nth(1).getAttribute("href")).endsWith(
      "/" + results[2].sha + "/package.json",
    ),
  );
  await button("Check exported calls").click();
  await page.getByText("1 candidate call", { exact: true }).waitFor();
  const matched = page.locator(".functionLinks a");
  assert.ok(
    (await matched.first().getAttribute("href")).endsWith(
      "/" + results[1].sha + "/src/checkout.ts#L10",
    ),
  );
  assert.ok(
    (await matched.last().getAttribute("href")).endsWith(
      "/" + results[2].sha + "/src/payments.ts#L1",
    ),
  );
  if (process.env.RO_PAIR_PREVIEW) {
    await page.locator(".functionLinks").first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: process.env.RO_PAIR_PREVIEW });
  }
  denyProvider = true;
  await button("Check exported calls").click();
  await page
    .getByText(/Could not verify the public provider revision/)
    .waitFor();
  assert.equal(await matched.count(), 0);
  denyProvider = false;
  await button("require · src/checkout.ts").click();
  await page
    .getByRole("heading", { name: "FILE · checkout.ts", exact: true })
    .waitFor();
  await button("Explore shop/payments").click();
  await page
    .getByText(/shop\/payments · 333333333/)
    .waitFor({ timeout: 15000 });
  await button("Back to shop/checkout").click();
  await page
    .getByText(/shop\/checkout · 222222222/)
    .waitFor({ timeout: 15000 });
  const layer = page.getByLabel("Relationship type");
  await button("Trace impact").click();
  await page.getByText("23 importers", { exact: true }).waitFor();
  await page.getByText("22 indirect", { exact: true }).waitFor();
  await button("Next").click();
  await page.getByText("7–12 of 23", { exact: true }).waitFor();
  await page.getByLabel("Search dependents").fill("cart.ts");
  await page.getByText("Static path · 22 steps", { exact: true }).waitFor();
  await button("Later steps").click();
  await page.getByText("11 · IMPORTS", { exact: true }).waitFor();
  await page.getByLabel("Search dependents").fill("");
  await page.getByLabel("Filter impact paths").selectOption("Candidates");
  await page.getByText("0 matches", { exact: true }).waitFor();
  await button("← Code graph").click();
  await layer.selectOption("Imports");
  await page.getByText("Imports · 24 matching links").waitFor();
  assert.equal(await page.locator(".codeDot").count(), 24);
  await layer.selectOption("Calls");
  await page.getByText("Calls · 144 matching links").waitFor();
  await layer.selectOption("All links");
  const plane = page.locator(".codePlane svg");
  const group = plane.locator(":scope > g");
  const before = await group.getAttribute("transform");
  const bounds = await plane.boundingBox();
  await page.mouse.move(bounds.x + 10, bounds.y + 10);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 50, bounds.y + 50, { steps: 4 });
  await page.mouse.up();
  assert.notEqual(await group.getAttribute("transform"), before);
  await button("Reset view").click();
  if (process.env.RO_CODE_PREVIEW)
    await page.screenshot({ path: process.env.RO_CODE_PREVIEW });
  await finder.fill("dispatch0");
  await finder.press("Enter");
  await button("dispatch0 → run1").click();
  await page.getByText("FUNCTION · run1", { exact: true }).waitFor();
  await button("Trace impact").click();
  await page.getByText("6 callers", { exact: true }).waitFor();
  await page.getByRole("button", { name: /dispatch0 Direct/ }).click();
  const proof = page.locator(".impactView .evidenceCard a");
  assert.ok(
    (await proof.getAttribute("href")).endsWith(
      "/" + results[1].sha + "/src/checkout.ts#L9",
    ),
  );
  if (process.env.RO_IMPACT_PREVIEW)
    await page.screenshot({ path: process.env.RO_IMPACT_PREVIEW });
  await button("← Code graph").click();
  await button("Neighbors").click();
  assert.ok((await page.locator(".codeDot").count()) < 240);
  await button("Zoom in code").click();
  await button("Reset view").click();
  await button("Files").click();
  await page.getByText(/Partial tree/).waitFor();
  await page.getByLabel("Find file").fill("order");
  await page.getByRole("button", { name: /src\/order.ts/ }).click();
  await page
    .locator(".fileRow")
    .getByText("checkout", { exact: true })
    .waitFor();
  assert.ok(
    (await page.getByText("L8", { exact: true }).getAttribute("href")).endsWith(
      "/" + results[1].sha + "/src/order.ts#L8",
    ),
  );
  await button("Candidate → src/pay.ts").click();
  await page.getByRole("heading", { name: "src/pay.ts" }).waitFor();
  await button("Map").click();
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
