import { server } from "./server.ts";
import { accounts } from "./accounts.ts";
import { accountSettings } from "./settings.ts";
import { fixtures } from "../worker/fixtures.ts";
import { createStore } from "../../packages/core/store.ts";
import { randomUUID } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
export function demo(
  port: number,
  store?: ReturnType<typeof createStore>,
  graphPath?: string,
) {
  const host = "127.0.0.1";
  const token = randomUUID();
  const app = server(
    store ? new Map() : fixtures(),
    (key) =>
      key === token
        ? {
            actor: "owner",
            tenant: "demo",
            epoch: 1,
            repos: ["payments", "web", "decoy"],
          }
        : undefined,
    ["demo"],
    store,
  );
  const root = "apps/web/dist/";
  app.addHook("onRequest", async (req, res) => {
    if (
      req.headers.host !== host + ":" + port ||
      (req.headers.origin &&
        req.headers.origin !== "http://" + host + ":" + port)
    )
      return res.code(403).send();
    res
      .header("Referrer-Policy", "no-referrer")
      .header("Cache-Control", "no-store")
      .header(
        "Content-Security-Policy",
        "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
      )
      .header("X-Content-Type-Options", "nosniff");
  });
  accounts(
    app,
    "http://" + host + ":" + port,
    accountSettings(),
    fetch,
    Date.now,
    graphPath,
  );
  app.get("/account", (_, res) =>
    res
      .type("text/html")
      .send(
        readFileSync(root + "index.html", "utf8").replace(
          "TOKEN_PLACEHOLDER",
          "",
        ),
      ),
  );
  app.get("/", (_, res) =>
    res
      .type("text/html")
      .send(
        readFileSync(root + "index.html", "utf8").replace(
          "TOKEN_PLACEHOLDER",
          token,
        ),
      ),
  );
  app.get("/favicon.ico", (_, res) => res.code(204).send());
  // Vite changes the asset names on rebuild while this server may stay up.
  app.get<{ Params: { name: string } }>("/assets/:name", (req, res) => {
    const { name } = req.params;
    if (
      !/^[a-zA-Z0-9_-]+\.(js|css|woff2?)$/.test(name) ||
      !existsSync(root + "assets/" + name)
    )
      return res.code(404).send();
    const mime = name.endsWith(".js")
      ? "text/javascript"
      : name.endsWith(".css")
        ? "text/css"
        : name.endsWith(".woff")
          ? "font/woff"
          : "font/woff2";
    return res.type(mime).send(readFileSync(root + "assets/" + name));
  });
  return app;
}
