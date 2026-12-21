import type { FastifyInstance, FastifyRequest } from "fastify";
import { randomBytes, createHash } from "node:crypto";
import { publicAnalysis } from "./public.ts";

type Provider = "google" | "github";
type Session = {
  id: string;
  name: string;
  provider: Provider;
  github?: string;
  login?: string;
  githubId?: number;
  installed: number[];
  expires: number;
  selected: number[];
};
type Flow = {
  state: string;
  verifier: string;
  provider: Provider;
  expires: number;
  parent?: string;
};
const nonce = () => randomBytes(32).toString("base64url");
const cookie = (name: string, value: string, seconds: number) =>
  name + "=" + value + "; HttpOnly; Path=/; SameSite=Lax; Max-Age=" + seconds;
function read(req: FastifyRequest, name: string) {
  return (
    req.headers.cookie
      ?.split(/; */)
      .find((v) => v.startsWith(name + "="))
      ?.slice(name.length + 1) ?? ""
  );
}

export function accounts(
  app: FastifyInstance,
  origin: string,
  env: NodeJS.ProcessEnv = process.env,
  send: typeof fetch = fetch,
  now = Date.now,
  graphPath?: string,
) {
  const sessions = new Map<string, Session>(),
    flows = new Map<string, Flow>();
  publicAnalysis(app, origin, send, graphPath);
  const slug = env.GITHUB_APP_SLUG;
  const config = {
    google: {
      id: env.GOOGLE_CLIENT_ID,
      secret: env.GOOGLE_CLIENT_SECRET,
      auth: "https://accounts.google.com/o/oauth2/v2/auth",
      exchange: "https://oauth2.googleapis.com/token",
    },
    github: {
      id: env.GITHUB_CLIENT_ID,
      secret: env.GITHUB_CLIENT_SECRET,
      auth: "https://github.com/login/oauth/authorize",
      exchange: "https://github.com/login/oauth/access_token",
    },
  };
  const available = {
    google: !!(config.google.id && config.google.secret),
    github: !!(config.github.id && config.github.secret),
  };
  function expire() {
    for (const map of [sessions, flows])
      for (const [k, v] of map) if (v.expires <= now()) map.delete(k);
  }
  const timer = setInterval(expire, 60000);
  timer.unref();
  app.addHook("onClose", async () => {
    clearInterval(timer);
    sessions.clear();
    flows.clear();
  });
  async function json(url: string, token?: string, body?: URLSearchParams) {
    const res = await send(url, {
      method: body ? "POST" : "GET",
      body,
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        Accept: "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
    });
    if (!res.ok) throw Error("Provider unavailable");
    return res.json();
  }
  const github = (path: string, token: string) =>
    json("https://api.github.com" + path, token);
  const session = (key: string) => {
    expire();
    return sessions.get(key);
  };
  for (const provider of ["google", "github"] as const) {
    const cfg = config[provider];
    const callback = "/auth/" + provider + "/callback";
    const redirect_uri = origin + callback;
    app.get("/auth/" + provider, (req, res) => {
      expire();
      if (!available[provider])
        return res.code(503).send({ error: "setup_required" });
      if (flows.size >= 256 || sessions.size >= 256)
        return res.code(429).send();
      const parent = read(req, "ro_session");
      const old = session(parent);
      if (old && (provider !== "github" || old.provider !== "google"))
        return res.redirect("/account");
      const key = nonce(),
        state = nonce(),
        verifier = nonce();
      flows.set(key, {
        state,
        verifier,
        provider,
        expires: now() + 300000,
        parent: old ? parent : undefined,
      });
      const params = new URLSearchParams({
        client_id: cfg.id!,
        redirect_uri,
        response_type: "code",
        state,
        code_challenge: createHash("sha256")
          .update(verifier)
          .digest("base64url"),
        code_challenge_method: "S256",
        ...(provider === "google"
          ? { scope: "openid profile", prompt: "select_account" }
          : {}),
      });
      return res
        .header("Set-Cookie", cookie("ro_flow", key, 300))
        .redirect(cfg.auth + "?" + params);
    });
    app.get(callback, async (req, res) => {
      const key = read(req, "ro_flow"),
        sid = read(req, "ro_session");
      const old = session(sid),
        flow = flows.get(key);
      const { state, code } = req.query as Record<string, string>;
      const fail = () => res.redirect("/account?failed=1");
      if (
        !flow ||
        flow.provider !== provider ||
        state !== flow.state ||
        flow.parent !== (old ? sid : undefined)
      )
        return fail();
      flows.delete(key);
      res.header("Set-Cookie", cookie("ro_flow", "", 0));
      if (!code || typeof code !== "string") return fail();
      try {
        const result = await json(
          cfg.exchange,
          undefined,
          new URLSearchParams({
            client_id: cfg.id!,
            client_secret: cfg.secret!,
            code,
            redirect_uri,
            grant_type: "authorization_code",
            code_verifier: flow.verifier,
          }),
        );
        const token = result.access_token;
        if (typeof token !== "string" || !token) return fail();
        const user =
          provider === "google"
            ? await json(
                "https://openidconnect.googleapis.com/v1/userinfo",
                token,
              )
            : await github("/user", token);
        if (
          provider === "google"
            ? typeof user.sub !== "string" || !user.sub
            : !Number.isSafeInteger(user.id) || typeof user.login !== "string"
        )
          return fail();
        if (old && session(sid) !== old) return fail();
        const id = nonce();
        sessions.delete(sid);
        sessions.set(id, {
          id:
            old?.id ??
            provider + ":" + (provider === "google" ? user.sub : user.id),
          provider: old?.provider ?? provider,
          name: old?.name ?? String(user.name || user.login || "Google user"),
          expires: Math.min(old?.expires ?? Infinity, now() + 3600000),
          selected: [],
          installed: [],
          ...(provider === "github"
            ? { github: token, login: user.login, githubId: user.id }
            : {}),
        });
        return res
          .header("Set-Cookie", cookie("ro_session", id, 3600))
          .redirect("/account");
      } catch {
        return fail();
      }
    });
  }
  app.get("/account/session", (req) => {
    const s = session(read(req, "ro_session"));
    return {
      available,
      install:
        slug && /^[a-z0-9-]+$/i.test(slug)
          ? "https://github.com/apps/" + slug + "/installations/new"
          : undefined,
      user: s ? { name: s.name, provider: s.provider, login: s.login } : null,
    };
  });
  app.post("/account/logout", (req, res) => {
    if (req.headers.origin !== origin) return res.code(403).send();
    sessions.delete(read(req, "ro_session"));
    flows.delete(read(req, "ro_flow"));
    return res
      .header("Set-Cookie", [
        cookie("ro_session", "", 0),
        cookie("ro_flow", "", 0),
      ])
      .code(204)
      .send();
  });
  async function pages(path: string, field: string, token?: string) {
    const rows = [];
    for (let page = 1; page <= 10; page++) {
      const data = await json(
        "https://api.github.com" + path + "?per_page=100&page=" + page,
        token,
      );
      const batch = field ? data[field] : data;
      if (!Array.isArray(batch)) throw Error();
      rows.push(...batch);
      if (batch.length < 100) return rows;
    }
    throw Error("Inventory limit reached");
  }
  app.route({
    method: ["GET", "POST"],
    url: "/account/repositories",
    handler: async (req, res) => {
      const sid = read(req, "ro_session"),
        s = session(sid);
      if (!s?.github) return res.code(401).send();
      const post = req.method === "POST";
      if (post && req.headers.origin !== origin) return res.code(403).send();
      const source = (req.query as { source?: string }).source ?? "public";
      if (source !== "public" && source !== "installed")
        return res.code(400).send();
      const slot = source === "public" ? "selected" : "installed";
      try {
        const repos = new Map<number, { id: number; name: string }>();
        if (source === "public") {
          const user = await github("/user", s.github);
          if (user.id !== s.githubId || !/^[-a-z0-9]+$/i.test(user.login))
            throw Error();
          for (const r of await pages("/users/" + user.login + "/repos", "")) {
            if (
              r.owner?.id === s.githubId &&
              r.private === false &&
              r.visibility === "public" &&
              Number.isSafeInteger(r.id) &&
              typeof r.full_name === "string"
            )
              repos.set(r.id, { id: r.id, name: r.full_name });
          }
        } else {
          const installs = await pages(
            "/user/installations",
            "installations",
            s.github,
          );
          if (installs.length > 20) throw Error();
          for (const inst of installs) {
            if (inst.suspended_at || !Number.isSafeInteger(inst.id)) continue;
            for (const r of await pages(
              "/user/installations/" + inst.id + "/repositories",
              "repositories",
              s.github,
            )) {
              if (
                r.private === false &&
                r.visibility === "public" &&
                Number.isSafeInteger(r.id) &&
                typeof r.full_name === "string"
              )
                repos.set(r.id, { id: r.id, name: r.full_name });
            }
          }
        }
        if (session(sid) !== s) return res.code(401).send();
        const ids = post
          ? (req.body as any)?.ids
          : s[slot].filter((id) => repos.has(id));
        if (
          !Array.isArray(ids) ||
          ids.length > 12 ||
          ids.some((id) => !repos.has(id))
        )
          return res.code(403).send();
        s[slot] = [...new Set<number>(ids)];
        return { repos: [...repos.values()], selected: s[slot] };
      } catch {
        s[slot] = [];
        return res.code(503).send({ error: "access_unverified" });
      }
    },
  });
}
