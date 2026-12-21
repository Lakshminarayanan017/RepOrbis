import Fastify from "fastify";
import { createHash } from "node:crypto";
import { publicAnalysis } from "../apps/api/public.ts";
export const origin = "http://127.0.0.1:4317";
export const names = ["example/storefront", "example/orders"];
export const urls = names.map((n) => "https://github.com/" + n);
export function publicFixture(repos, language, versions = {}) {
  const app = Fastify();
  publicAnalysis(app, origin, async (input) => {
    const url = String(input);
    for (const [i, name] of names.entries()) {
      const meta = "https://api.github.com/repos/" + name,
        sha = String(versions[i] ?? i + 1).repeat(40),
        root = String(versions[i] ?? i + 1).repeat(40);
      const tree = Object.entries(repos[i]).map(([path, text]) => ({
        path,
        mode: "100644",
        type: "blob",
        size: Buffer.byteLength(text),
        sha: createHash("sha1")
          .update("blob " + Buffer.byteLength(text) + "\0" + text)
          .digest("hex"),
      }));
      if (url === meta)
        return Response.json({
          id: i + 1,
          full_name: name,
          private: false,
          visibility: "public",
          language: i ? language : "JavaScript",
          default_branch: "main",
        });
      if (url === meta + "/commits?per_page=1") return Response.json([{ sha }]);
      if (url === meta + "/contents/package.json?ref=" + sha)
        return new Response(null, { status: 404 });
      if (url === meta + "/git/commits/" + sha)
        return Response.json({ sha, tree: { sha: root } });
      if (url === meta + "/git/trees/" + root + "?recursive=1")
        return Response.json({ sha: root, truncated: false, tree });
      for (const f of tree) {
        const text = repos[i][f.path];
        if (url === meta + "/git/blobs/" + f.sha)
          return Response.json({
            ...f,
            encoding: "base64",
            content: Buffer.from(text).toString("base64"),
          });
        if (
          url ===
          "https://raw.githubusercontent.com/" + name + "/" + sha + "/" + f.path
        )
          return new Response(text);
      }
    }
    throw Error("Unexpected fixture request");
  });
  return app;
}
