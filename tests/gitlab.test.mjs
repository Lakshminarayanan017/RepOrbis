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

test("remote GitLab LFS manifests require opt-in, a matching digest and final project authorization", async () => {
  const content = '{"name":"catalog"}';
  for (const mode of [
    "pointer",
    "success",
    "corrupt",
    "quota",
    "over",
    "revoked",
  ]) {
    const size = mode === "over" ? 65537 : content.length;
    const pointer =
      "version https://git-lfs.github.com/spec/v1\noid sha256:" +
      createHash("sha256").update(content).digest("hex") +
      "\nsize " +
      size +
      "\n";
    const blob = createHash("sha1")
      .update("blob " + pointer.length + "\0" + pointer)
      .digest("hex");
    let downloads = 0,
      lookups = 0;
    const send = async (input, init) => {
      assert.equal(init.credentials, "omit");
      assert.equal(init.redirect, "error");
      const path = input.slice(base.length);
      if (path === "org%2Fteam%2Fdemo")
        return Response.json({
          id: 5,
          visibility:
            ++lookups > 1 && mode === "revoked" ? "private" : "public",
          path_with_namespace: "org/team/demo",
        });
      if (path === "5/repository/commits/" + pin)
        return Response.json({ id: pin });
      if (path.startsWith("5/repository/tree?"))
        return Response.json([{ ...entry("app/package.json"), id: blob }]);
      if (path === "5/repository/blobs/" + blob + "/raw")
        return new Response(pointer);
      assert.equal(
        path,
        "5/repository/files/app%2Fpackage.json/raw?lfs=true&ref=" + pin,
      );
      downloads++;
      if (mode === "quota") return new Response(null, { status: 429 });
      return new Response(
        mode === "corrupt" ? "x".repeat(content.length) : content,
      );
    };
    const pending = gitlabInventory(
      url,
      pin,
      send,
      undefined,
      mode !== "pointer",
    );
    if (["corrupt", "quota", "revoked"].includes(mode))
      await assert.rejects(
        pending,
        /LFS manifest mismatch|quota|Public project/,
      );
    else {
      const report = await pending;
      assert.equal(
        report.lfs[0].status,
        mode === "over"
          ? "over-budget"
          : mode === "pointer"
            ? "pointer"
            : "verified",
      );
      assert.equal(
        report.layout.roots[0].name,
        mode === "success" ? "catalog" : undefined,
      );
      assert.equal(report.layout.gaps.length, mode === "success" ? 0 : 1);
    }
    assert.equal(downloads, ["pointer", "over"].includes(mode) ? 0 : 1);
  }
});
