// Exercise the local Fastify app without a listening port or external traffic.
export async function routeDemo(page, app) {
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
}
