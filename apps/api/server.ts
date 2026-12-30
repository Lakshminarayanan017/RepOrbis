import Fastify from "fastify";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import Ajv from "ajv/dist/2020.js";
import { createStore } from "../../packages/core/store.ts";
import { report } from "../../packages/core/impact.ts";
import { hash, type Snapshot } from "../worker/index.ts";

type Grant = {
  tenant: string;
  actor: string;
  epoch: number;
  repos: string[];
  restricted?: boolean;
};
type Resolve = (token: string) => Grant | undefined | null;
const spec = parse(readFileSync("docs/mark-3/openapi.yaml", "utf8"));
const ajv = new Ajv({ strict: false });
const validator = (name: string) =>
  ajv.compile({
    components: spec.components,
    $ref: "#/components/schemas/" + name,
  });
const valid = validator("ImpactRequest"),
  validPage = validator("ImpactPage");

export function server(
  inputs: Map<string, Snapshot>,
  resolve: Resolve,
  tenants = ["demo"],
  store = createStore(),
) {
  const app = Fastify({ bodyLimit: 4096 });
  for (const tenant of tenants)
    for (const [id, s] of inputs) store.publish(tenant, id, s);
  app.addHook("onClose", async () => store.close());
  const cursors = new Map<
    string,
    { expires: number; request: string; start: number }
  >();
  app.setErrorHandler((err: any, req, res) => {
    res.code(err.statusCode === 400 ? 400 : 503).send({
      code:
        err.statusCode === 400 ? "invalid_request" : "temporarily_unavailable",
      requestId: req.id,
    });
  });
  app.route<{
    Params: { workspace: string; generation: string; id: string };
    Querystring: { name?: string };
    Body: {
      target: string;
      generation: string;
      pageSize: number;
      maxCrossings: number;
      cursor?: string;
    };
  }>({
    method: ["GET", "POST"],
    url: "/v1/workspaces/:workspace/*",
    handler(req, res) {
      res.header("Cache-Control", "no-store");
      const fail = (status: number, code: string) =>
        res.code(status).send({ code, requestId: req.id });
      const missing = () => fail(404, "unavailable"),
        invalid = () => fail(400, "invalid_request"),
        restart = () => fail(409, "restart_required"),
        offline = () => fail(503, "temporarily_unavailable");
      const auth = req.headers.authorization;
      if (!auth?.startsWith("Bearer ")) return fail(401, "unauthenticated");
      const token = auth.slice(7);
      const grant = resolve(token);
      if (grant === null) return offline();
      if (!grant) return fail(401, "unauthenticated");
      const guard = hash(grant);
      const check = () => {
        const fresh = resolve(token);
        return fresh === null
          ? offline()
          : hash(fresh ?? null) !== guard
            ? missing()
            : undefined;
      };
      const { workspace } = req.params;
      const rev = store.current(grant.tenant, workspace);
      if (!rev || !store.canRead(grant.tenant, workspace, rev, grant.repos))
        return missing();
      const s = store.read(grant.tenant, workspace, rev);
      const job = store.job(grant.tenant, workspace);
      const stale =
        !!job && (job.state !== "done" || Number(job.expected) + 1 !== rev);
      const visible = new Set(grant.repos);
      const allowed = (repo: string) => visible.has(repo);
      s.proof = s.proof.filter((e) => allowed(e.repository));
      s.entities = s.entities.filter((e) => allowed(e.repository));
      s.issues = s.issues.filter(allowed);
      const evidence = new Set(s.proof.map((p) => p.id));
      s.edges = s.edges.filter((e) =>
        e.evidence.every((id) => evidence.has(id)),
      );
      const generation = hash([
        workspace,
        guard,
        s.entities,
        s.edges,
        s.issues,
      ]);
      const deliver = (body: unknown) => check() ?? res.send(body);
      const path = (req.params as any)["*"].split("/");
      const get = req.method === "GET";
      if (get && path.join("/") === "generations/current")
        return deliver({ generation, freshness: stale ? "stale" : "current" });
      if (get && path[0] === "generations") {
        if (path[1] !== generation) return restart();
        if (path.length === 3 && path[2] === "symbols") {
          const name = req.query.name;
          if (
            typeof name !== "string" ||
            !name.length ||
            name.length > 256 ||
            Object.keys(req.query).length !== 1
          )
            return invalid();
          return deliver({
            matches: s.entities
              .filter(
                (n) =>
                  n.field && (n.label === name || n.label.endsWith("." + name)),
              )
              .map(({ id, label, repository, evidence }) => ({
                id,
                label,
                repository,
                evidence,
              })),
          });
        }
        if (path.length === 4 && path[2] === "evidence") {
          const e = s.proof.find((p) => p.id === path[3]);
          return e
            ? deliver(grant.restricted ? { ...e, excerpt: "[withheld]" } : e)
            : missing();
        }
        // Local label extension keeps opaque identifiers out of display text.
        if (path.length === 3 && path[2] === "labels")
          return deliver({
            nodes: s.entities,
            unresolved: s.edges
              .filter((e) => !e.target)
              .map((e) => ({
                name: e.name,
                line: e.line,
                evidence: e.evidence[0],
              })),
          });
      }
      if (!get && path.join("/") === "impact") {
        const body = req.body;
        if (!valid(body)) return invalid();
        if (body.generation !== generation) return restart();
        if (!s.entities.some((n) => n.field && n.id === body.target))
          return missing();
        const { cursor, ...rest } = body;
        const key = hash([guard, workspace, rest]);
        const page = cursor ? cursors.get(cursor) : undefined;
        if (
          cursor &&
          (!page || page.request !== key || page.expires <= Date.now())
        )
          return restart();
        const denied = check();
        if (denied) return denied;
        const result = report(s, body.target, body.maxCrossings);
        if (stale) result.reasons.push("stale");
        const start = page?.start ?? 0,
          end = start + body.pageSize;
        let next;
        if (result.findings.length > end) {
          for (const [k, p] of cursors)
            if (p.expires <= Date.now()) cursors.delete(k);
          if (cursors.size >= 256) return fail(429, "rate_limited");
          next = randomUUID();
          cursors.set(next, {
            request: key,
            expires: Date.now() + 300000,
            start: end,
          });
          result.reasons.push("page");
        }
        const out = {
          ...result,
          generation,
          coverage: result.reasons.length ? "partial" : "complete",
          findings: result.findings.slice(start, end),
          ...(next ? { cursor: next } : {}),
        };
        if (!validPage(out)) throw Error("Response contract mismatch");
        return deliver(out);
      }
      return missing();
    },
  });
  return app;
}
