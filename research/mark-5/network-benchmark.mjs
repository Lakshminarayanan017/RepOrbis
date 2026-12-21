// Run against the built and running local app. Only synthetic API responses.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const origin = "http://127.0.0.1:4317";
  const results = Array.from({ length: 4 }, (_, i) => ({
    name: "bench/project" + i,
    sha: String(i + 1).repeat(40),
    status: "Root manifest read",
    dependencies: [],
    language: "TypeScript",
    packageName: "project" + i,
  }));
  const nodes = Array.from({ length: 2500 }, (_, id) => ({
    id,
    kind: id % 25 ? "function" : "file",
    name: "symbol" + id,
    line: (id % 25) + 1,
    file: "src/module" + Math.floor(id / 25) + ".ts",
  }));
  const edges = nodes.flatMap(({ id }) => [
    { from: id, to: (id + 1) % 2500, kind: "calls", line: 1 },
    { from: id, to: (id + 17) % 2500, kind: "calls", line: 2 },
  ]);
  const map = {
    nodes,
    edges,
    failed: [],
    invalid: [],
    skipped: { limit: 0 },
    packageCalls: [],
    packageExports: [],
    requests: [],
    unresolvedCalls: 0,
  };
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== origin) return route.abort();
    if (u.pathname === "/account/session")
      return route.fulfill({ json: { available: {}, user: null } });
    if (u.pathname === "/account/public-analysis")
      return route.fulfill({ json: { results, edges: [] } });
    if (u.pathname === "/account/discovery") {
      const { url, sha } = route.request().postDataJSON();
      return route.fulfill({ json: { name: url.slice(19), sha, map } });
    }
    return route.continue();
  });
  await page.goto(origin + "/account");
  await page
    .getByLabel("Public repository URLs")
    .fill(results.map((r) => "https://github.com/" + r.name).join("\n"));
  await page.getByText(/Analyze public repos/).click();
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Workspace").click();
  await button("Build workspace graph").click();
  await button("Network overview").waitFor();
  const start = performance.now();
  await button("Network overview").click();
  await page.getByText("10000 nodes · 20000 links", { exact: true }).waitFor();
  const settle = () =>
    page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => resolve(true)),
          ),
        ),
    );
  await settle();
  const initial = performance.now() - start;
  const samples = [];
  for (let i = 0; i < 12; i++) {
    const t = performance.now();
    await button(i % 2 ? "Fit network" : "Zoom in network").click();
    await page.getByText(i % 2 ? "100%" : "125%", { exact: true }).waitFor();
    await settle();
    samples.push(Math.round(performance.now() - t));
  }
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      browser: browser.version(),
      nodes: 10000,
      edges: 20000,
      openMs: Math.round(initial),
      zoomFitMs: samples,
    }),
  );
} finally {
  await browser.close();
}
