import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { gitlabInventory } from "../apps/api/gitlab.ts";
const url = "https://gitlab.com/org/team/demo",
  base = "https://gitlab.com/api/v4/projects/",
  pin = "a".repeat(40);
const body = '{"name":"demo","workspaces":["apps/*"]}';
const hash = createHash("sha1")
  .update("blob " + body.length + "\0" + body)
  .digest("hex");
const entry = (path) => ({ path, id: hash, mode: "100644", type: "blob" });
function fixture(options = {}) {
  let reads = 0;
  const calls = [];
  const send = async (input, init) => {
    assert.equal(init.redirect, "error");
    assert.equal(init.credentials, "omit");
    assert.ok(input.startsWith(base));
    const path = input.slice(base.length);
    calls.push(path);
    if (path === "org%2Fteam%2Fdemo")
      return Response.json({
        id: 5,
        visibility: "public",
        path_with_namespace: "org/team/demo",
        default_branch: "release/main",
        ...(++reads === 1 ? options.first : options.last),
      });
    if (
      path === "5/repository/commits/" + pin ||
      path === "5/repository/commits/release%2Fmain"
    )
      return Response.json({ id: options.commit ?? pin });
    if (path === "5/repository/blobs/" + hash + "/raw")
      return new Response(options.body ?? body);
    const page = Number(new URL(input).searchParams.get("page"));
    assert.equal(
      path,
      "5/repository/tree?recursive=true&per_page=100&page=" +
        page +
        "&ref=" +
        pin,
    );
    if (options.quota) return new Response(null, { status: 429 });
    if (options.long)
      return Response.json([entry("x" + page + ".ts")], {
        headers: { "x-next-page": String(page + 1) },
      });
    return page === 1
      ? Response.json(
          [
            entry("package.json"),
            entry("vendor/skip.ts"),
            { ...entry("link"), mode: "120000" },
          ],
          { headers: { "x-next-page": options.next ?? "2" } },
        )
      : Response.json(
          [entry(options.duplicate ? "package.json" : "apps/web/package.json")],
          { headers: { "x-next-page": "" } },
        );
  };
  return { send, calls };
}
test("GitLab default branch and full pin use immutable tree pagination and verified manifest membership", async () => {
  for (const ref of [undefined, pin]) {
    const { send, calls } = fixture();
    const result = await gitlabInventory(url, ref, send);
    assert.equal(result.commit, pin);
    assert.equal(result.files.length, 2);
    assert.equal(result.symlinks, 1);
    assert.equal(result.truncated, false);
    assert.deepEqual(result.layout.roots[1].memberships, ["package.json"]);
    assert.equal(result.files[0].size, undefined);
    assert.equal(calls.at(-1), calls[0]);
  }
});
test("GitLab rejects private projects, access changes, malformed pages, tampering and mismatched pins", async () => {
  for (const opts of [
    { first: { visibility: "internal" } },
    { last: { visibility: "private" } },
    { last: { id: 7 } },
    { last: { repository_access_level: "disabled" } },
    { last: { repository_access_level: "private" } },
    { commit: "b".repeat(40) },
    { duplicate: true },
    { next: "6" },
    { body: "tampered" },
    { quota: true },
  ]) {
    const { send, calls } = fixture(opts);
    await assert.rejects(
      gitlabInventory(url, pin, send),
      /Public project|Revision mismatch|Invalid tree|Manifest mismatch|quota/,
    );
    if (opts.first) assert.equal(calls.length, 1);
  }
});
test("GitLab stops at the page budget, rejects URL redirects and respects cancellation", async () => {
  const { send, calls } = fixture({ long: true });
  for (const u of [
    url + "/../x",
    url + "?ref=x",
    "https://gitlab.com.example.org/x/y",
    url + "/-/tree/main",
  ])
    await assert.rejects(gitlabInventory(u, pin, send));
  await assert.rejects(gitlabInventory(url, pin, send, AbortSignal.abort()));
  assert.equal(calls.length, 0);
  const result = await gitlabInventory(url, pin, send);
  assert.equal(result.truncated, true);
  assert.equal(result.files.length, 50);
});
