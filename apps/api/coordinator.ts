import Fastify from "fastify";
import type { authority } from "../../packages/core/access.ts";
import type { createStore } from "../../packages/core/store.ts";
import { hash, type Snapshot } from "../worker/index.ts";

// Separate internal service for controlled replay. No worker-supplied commands,
// repository addresses, tenant selection or expected revisions.
export function coordinator(
  access: ReturnType<typeof authority>,
  store: ReturnType<typeof createStore>,
  tasks: {
    tenant: string;
    workspace: string;
    epoch: number;
    snapshot: Snapshot;
  }[],
  ttl = 60000,
) {
  const app = Fastify({ bodyLimit: 1024 * 1024 });
  app.setErrorHandler((_e, _req, res) =>
    res.code(503).send({ code: "unavailable" }),
  );
  const queue = tasks.map(({ tenant, workspace, epoch, snapshot }) => ({
    tenant,
    workspace,
    epoch,
    profile: snapshot.profile,
    repos: Object.keys(snapshot.pins),
    input: hash([epoch, snapshot]),
  }));
  if (
    new Set(queue.map((t) => JSON.stringify([t.tenant, t.workspace]))).size !==
    queue.length
  )
    throw Error("Duplicate task");
  app.post<{
    Body: {
      action: string;
      workspace?: string;
      ticket?: string;
      snapshot?: Snapshot;
    };
  }>("/worker", (req, res) => {
    res.header("Cache-Control", "no-store");
    const auth = req.headers.authorization;
    const deny = () => res.code(404).send({ code: "unavailable" });
    if (!auth?.startsWith("Bearer ") || !req.body) return deny();
    const result = access.withWorker(auth.slice(7), (grant) => {
      for (const task of queue) {
        const { tenant, workspace, input, profile, epoch, repos } = task;
        if (
          tenant !== grant.tenant ||
          epoch !== grant.epoch ||
          !repos.every((repo) => grant.repos.includes(repo))
        )
          continue;
        const ticket = (nonce: string) =>
          hash([tenant, workspace, input, grant.actor, nonce]);
        if (req.body.action === "claim") {
          try {
            const lease = store.claim(tenant, workspace, input, ttl);
            if (lease)
              return { workspace, profile, ticket: ticket(lease.token) };
          } catch (e) {
            if (!(e instanceof Error && e.message === "Index busy")) throw e;
          }
          continue;
        }
        if (req.body.action !== "publish" || workspace !== req.body.workspace)
          continue;
        const job = store.job(tenant, workspace);
        if (
          !job ||
          job.state !== "running" ||
          job.input !== input ||
          ticket(String(job.token)) !== req.body.ticket ||
          hash([epoch, req.body.snapshot]) !== input
        )
          return;
        const expected = Number(job.expected);
        try {
          const revision = store.publish(
            tenant,
            workspace,
            req.body.snapshot!,
            expected,
            { tenant, workspace, input, expected, token: String(job.token) },
          );
          return { revision };
        } catch (e) {
          if (e instanceof Error && e.message === "Lost lease") return;
          throw e;
        }
      }
      if (req.body.action === "claim") return { idle: true };
    });
    return result ? res.send(result) : deny();
  });
  return app;
}
