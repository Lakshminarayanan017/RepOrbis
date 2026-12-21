import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { accounts } from "../apps/api/accounts.ts";
const origin = "http://127.0.0.1:4317";
function setup(noInstallations = false) {
  const app = Fastify();
  let time = 0,
    denied = false,
    calls = 0;
  const mock: typeof fetch = async (url, init) => {
    calls++;
    if (denied) return new Response(null, { status: 429 });
    const path = new URL(String(url)).pathname;
    if (init?.method === "POST") {
      assert.ok(new URLSearchParams(String(init.body)).get("code_verifier"));
      return Response.json({ access_token: "server-only" });
    }
    if (path === "/users/test/repos") {
      assert.equal((init?.headers as any).Authorization, undefined);
      return Response.json([
        {
          id: 2,
          full_name: "a/b",
          private: false,
          visibility: "public",
          owner: { id: 5 },
        },
        {
          id: 3,
          private: true,
          visibility: "private",
          owner: { id: 5 },
          full_name: "hidden",
        },
      ]);
    }
    assert.equal((init?.headers as any).Authorization, "Bearer server-only");
    if (path === "/user") return Response.json({ id: 5, login: "test" });
    if (path.endsWith("userinfo"))
      return Response.json({ sub: "123", name: "Alex" });
    if (path === "/user/installations")
      return Response.json({
        installations: noInstallations ? [] : [{ id: 1 }],
      });
    if (path === "/user/installations/1/repositories")
      return Response.json({
        repositories: [
          { id: 2, full_name: "a/b", private: false, visibility: "public" },
          { id: 3, private: true, visibility: "private", full_name: "hidden" },
        ],
      });
    throw Error();
  };
  accounts(
    app,
    origin,
    {
      GOOGLE_CLIENT_ID: "client",
      GOOGLE_CLIENT_SECRET: "secret",
      GITHUB_CLIENT_ID: "client",
      GITHUB_CLIENT_SECRET: "secret",
    },
    mock,
    () => time,
  );
  async function start(p: string, cookie = "") {
    const res = await app.inject({ url: "/auth/" + p, headers: { cookie } });
    const params = new URL(String(res.headers.location)).searchParams;
    assert.equal(params.get("code_challenge_method"), "S256");
    const url =
      "/auth/" + p + "/callback?code=test&state=" + params.get("state");
    const headers = { cookie: cookie + "; ro_flow=" + res.cookies[0].value };
    return { url, headers };
  }
  async function login(p: string, cookie = "") {
    const request = await start(p, cookie);
    const res = await app.inject(request);
    assert.equal(res.headers.location, "/account");
    assert.equal(
      (await app.inject(request)).headers.location,
      "/account?failed=1",
    );
    const c = res.cookies.find((c) => c.name === "ro_session")!;
    assert.ok(c.httpOnly);
    return "ro_session=" + c.value;
  }
  return {
    app,
    login,
    start,
    expire() {
      time += 3600001;
    },
    deny() {
      denied = true;
    },
    calls: () => calls,
  };
}
test("public discovery and selection without installations", async (t) => {
  const { app, login } = setup(true);
  t.after(() => app.close());
  const headers = { cookie: await login("github"), origin };
  const url = "/account/repositories";
  assert.deepEqual((await app.inject({ url, headers })).json().repos, [
    { id: 2, name: "a/b" },
  ]);
  assert.deepEqual(
    (
      await app.inject({ url, headers, method: "POST", payload: { ids: [2] } })
    ).json().selected,
    [2],
  );
  assert.deepEqual(
    (await app.inject({ url: url + "?source=installed", headers })).json()
      .repos,
    [],
  );
  assert.deepEqual((await app.inject({ url, headers })).json().selected, [2]);
  assert.equal(
    (await app.inject({ url: url + "?source=private", headers })).statusCode,
    400,
  );
});
test("anonymous analysis pins package names, rejects foreign URLs and never reads private contents", async (t) => {
  const app = Fastify();
  t.after(() => app.close());
  const paths: string[] = [];
  const sha = "a".repeat(40);
  accounts(app, origin, {}, async (input, init) => {
    const u = new URL(String(input));
    assert.equal(u.origin, "https://api.github.com");
    assert.equal((init?.headers as any).Authorization, undefined);
    assert.equal(init?.redirect, "error");
    paths.push(u.pathname);
    const name = u.pathname.split("/").slice(2, 4).join("/");
    if (name === "org/private")
      return Response.json({
        private: true,
        full_name: name,
        visibility: "private",
      });
    if (u.pathname.endsWith("/commits")) return Response.json([{ sha }]);
    if (u.pathname.endsWith("/package.json")) {
      assert.equal(u.searchParams.get("ref"), sha);
      const manifest =
        name === "org/one"
          ? { name: "client", dependencies: { orders: "1.0.0" } }
          : { name: "orders", version: "1.1.0" };
      return Response.json({
        type: "file",
        encoding: "base64",
        content: Buffer.from(JSON.stringify(manifest)).toString("base64"),
      });
    }
    return Response.json({
      private: false,
      full_name: name,
      visibility: "public",
      default_branch: "main",
    });
  });
  const post = (urls: string[]) =>
    app.inject({
      url: "/account/public-analysis",
      method: "POST",
      headers: { origin },
      payload: { urls },
    });
  for (const u of [
    "http://localhost/foo",
    "https://github.com/../foo",
    "https://github.com/x/a?x",
    "https://github.com.evil/x/y",
    "https://github.com/x/y/tree/main",
  ])
    assert.equal((await post([u])).statusCode, 400);
  assert.equal(paths.length, 0);
  const result = (
    await post(
      ["one", "two", "private"].map((n) => "https://github.com/org/" + n),
    )
  ).json();
  assert.deepEqual(result.edges, [
    {
      from: "org/one",
      to: "org/two",
      pkg: "orders",
      ambiguous: false,
      compatibility: "incompatible",
    },
  ]);
  assert.equal(paths.filter((p) => p.includes("private")).length, 1);
});
test("network denial is distinguished without leaking request details", async (t) => {
  const app = Fastify();
  t.after(() => app.close());
  accounts(app, origin, {}, async () => {
    throw new TypeError("blocked", { cause: { code: "EACCES" } });
  });
  const r = await app.inject({
    url: "/account/public-analysis",
    method: "POST",
    headers: { origin },
    payload: { urls: ["https://github.com/org/app"] },
  });
  assert.equal(
    r.json().results[0].status,
    "Server network access to GitHub denied",
  );
  assert.equal(r.json().results[0].sha, "");
  assert.deepEqual(r.json().edges, []);
});
test("state, provider, browser and expiry are bound before exchange", async (t) => {
  const { app, start, expire, calls } = setup();
  t.after(() => app.close());
  const r = await start("google");
  for (const req of [
    { url: r.url },
    { ...r, url: r.url + "x" },
    { ...r, url: r.url.replace("google", "github") },
  ]) {
    assert.equal((await app.inject(req)).headers.location, "/account?failed=1");
  }
  expire();
  assert.equal((await app.inject(r)).headers.location, "/account?failed=1");
  assert.equal(calls(), 0);
});
test("Google sign-in requires explicit GitHub connection and rotates the session", async (t) => {
  const { app, login, deny } = setup();
  t.after(() => app.close());
  const first = await login("google");
  const url = "/account/repositories";
  assert.equal(
    (await app.inject({ url, headers: { cookie: first } })).statusCode,
    401,
  );
  const cookie = await login("github", first);
  assert.equal(
    (
      await app.inject({ url: "/account/session", headers: { cookie: first } })
    ).json().user,
    null,
  );
  const headers = { cookie, origin };
  const data = await app.inject({ url: "/account/session", headers });
  assert.deepEqual(data.json().user, {
    name: "Alex",
    provider: "google",
    login: "test",
  });
  assert.ok(!data.body.includes("server-only"));
  const post = (ids: number[]) =>
    app.inject({ url, method: "POST", headers, payload: { ids } });
  assert.equal((await post([3])).statusCode, 403);
  assert.deepEqual((await post([2])).json(), {
    repos: [{ id: 2, name: "a/b" }],
    selected: [2],
  });
  deny();
  assert.equal((await app.inject({ url, headers })).statusCode, 503);
});
test("direct GitHub login, origin checks, logout and expiry", async (t) => {
  const { app, login, expire } = setup();
  t.after(() => app.close());
  const cookie = await login("github");
  const url = "/account/logout";
  assert.equal(
    (await app.inject({ url, method: "POST", headers: { cookie } })).statusCode,
    403,
  );
  assert.equal(
    (await app.inject({ url, method: "POST", headers: { cookie, origin } }))
      .statusCode,
    204,
  );
  assert.equal(
    (await app.inject({ url: "/account/session", headers: { cookie } })).json()
      .user,
    null,
  );
  const other = await login("github");
  expire();
  assert.equal(
    (
      await app.inject({
        url: "/account/repositories",
        headers: { cookie: other },
      })
    ).statusCode,
    401,
  );
});
