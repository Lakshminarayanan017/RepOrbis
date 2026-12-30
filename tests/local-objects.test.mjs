import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { cpSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { SnapshotQueue } from "../apps/local/snapshot.ts";
import { inventory, pin } from "../apps/local/git.ts";
import { bindModule, selections } from "../apps/local/selection.ts";
import { localObjects } from "../apps/local/objects.ts";
function fixture(t) {
  const base = mkdtempSync(join(tmpdir(), "ro-objects-"));
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([k]) => !k.toUpperCase().startsWith("GIT_") && k !== "REPORBIS_EXCLUDE",
    ),
  );
  Object.assign(env, {
    GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    REPORBIS_DATA_DIR: base,
  });
  t.after(() => rmSync(base, { recursive: true, force: true, maxRetries: 3 }));
  function repo(id) {
    const cwd = join(base, id);
    mkdirSync(cwd);
    const git = (...args) =>
      execFileSync(
        "git",
        [
          "-c",
          "user.name=Test",
          "-c",
          "user.email=local@example.invalid",
          "-c",
          "core.autocrlf=false",
          ...args,
        ],
        { cwd, env, encoding: "utf8", windowsHide: true },
      ).trim();
    git("init", "-q", "--template=");
    return {
      selection: { id, root: cwd },
      cwd,
      git,
      write: (name, text) => writeFileSync(join(cwd, name), text),
      commit: () => {
        git("add", ".");
        git("commit", "-qm", "fixture");
        return git("rev-parse", "HEAD");
      },
    };
  }
  const run = (cmd, ...args) =>
    execFileSync(
      process.execPath,
      ["--import", "tsx", "apps/local/" + cmd + ".ts", ...args],
      { env, encoding: "utf8", windowsHide: true, stdio: "pipe" },
    );
  return { repo, run, base };
}
function object(repo, path, content) {
  const oid = createHash("sha256").update(content).digest("hex");
  const file = join(
    repo.cwd,
    ".git",
    "lfs",
    "objects",
    oid.slice(0, 2),
    oid.slice(2, 4),
    oid,
  );
  mkdirSync(dirname(file), { recursive: true });
  const pointer =
    "version https://git-lfs.github.com/spec/v1\noid sha256:" +
    oid +
    "\nsize " +
    Buffer.byteLength(content) +
    "\n";
  repo.write(path, pointer);
  return { file, pointer, restore: () => writeFileSync(file, content) };
}
test("LFS verification respects explicit opt-in, content changes, cache boundaries and byte limits", (t) => {
  const { repo } = fixture(t),
    api = repo("api");
  const code = "export interface User { name:string }";
  const source = object(api, "user.ts", code);
  const manifest = object(
    api,
    "package.json",
    '{"name":"checkout","dependencies":{"express":"1"}}',
  );
  api.commit();
  const q = new SnapshotQueue(":memory:");
  t.after(() => q.close());
  const opt = { ...api.selection, lfs: true };
  assert.equal(q.run(api.selection).report.objects, undefined);
  assert.deepEqual(
    q.run(opt).report.objects.map((x) => x.status),
    ["missing", "missing"],
  );
  manifest.restore();
  source.restore();
  const verified = q.run(opt);
  assert.equal(verified.reused, false);
  assert.deepEqual(
    verified.report.objects.map((x) => x.status),
    ["verified", "verified"],
  );
  assert.equal(verified.report.layout.roots[0].name, "checkout");
  assert.ok(!JSON.stringify(verified.report).includes(code));
  const sources = new Map();
  assert.equal(inventory(pin(opt), sources).lfsVerified, 2);
  assert.equal(sources.get("/api/user.ts").excerpt, code);
  const read = localObjects(join(api.cwd, ".git"));
  assert.equal(read(source.pointer, 2).status, "over-budget");
  assert.equal(read("invalid", 100).status, "invalid");
  writeFileSync(source.file, "x".repeat(code.length));
  assert.equal(q.run(opt).report.objects[1].status, "invalid");
  assert.equal(inventory(pin(opt), new Map()).lfsSkipped, 1);
  assert.equal(q.run(api.selection).report.layout.roots[0].name, undefined);
});
test("module mapping reads the gitlink, not the checkout HEAD, with inherited exclusions and pinned replay", (t) => {
  const { repo, run } = fixture(t);
  const child = repo("billing"),
    parent = repo("shop");
  child.write("private.ts", "export const hidden=1");
  const source = object(
    child,
    "billing.ts",
    "export interface Bill { price:number }",
  );
  source.restore();
  const earlier = child.commit();
  child.write("new.ts", "export const added=1");
  child.commit();
  parent.write("shop.ts", "export const open=true");
  parent.write(
    ".gitmodules",
    '[submodule "billing"]\n path = modules/billing\n url = https://example.invalid/never-fetch.git\n',
  );
  parent.git("add", ".");
  parent.git(
    "update-index",
    "--add",
    "--cacheinfo",
    "160000," + earlier + ",modules/billing",
  );
  parent.git("commit", "-qm", "submodule");
  const base = { ...parent.selection, pin: parent.git("rev-parse", "HEAD") };
  const binding = { parent: "shop", path: "modules/billing" };
  const linked = bindModule(child.selection, binding, base);
  assert.equal(linked.pin, earlier);
  assert.throws(
    () => bindModule(child.selection, { ...binding, path: "shop.ts" }, base),
    /gitlink/,
  );
  assert.throws(
    () => bindModule(child.selection, { ...binding, path: "../billing" }, base),
    /excluded/,
  );
  const before = process.env.REPORBIS_EXCLUDE;
  try {
    process.env.REPORBIS_EXCLUDE = '["modules/billing/private.ts"]';
    const q = new SnapshotQueue(":memory:");
    try {
      assert.deepEqual(
        q.run(linked).report.files.map((x) => x.path),
        ["billing.ts"],
      );
    } finally {
      q.close();
    }
    process.env.REPORBIS_EXCLUDE = '["modules/billing"]';
    assert.throws(() => bindModule(child.selection, binding, base), /excluded/);
  } finally {
    if (before === undefined) delete process.env.REPORBIS_EXCLUDE;
    else process.env.REPORBIS_EXCLUDE = before;
  }
  const args = [
    "--lfs",
    "billing=" + child.cwd,
    "shop=" + parent.cwd,
    "--module=billing:shop:modules/billing",
  ];
  for (const flags of [[], ["--resume"]]) {
    const list = run("inventory", ...args, ...flags)
      .trim()
      .split(/\r?\n/)
      .map(JSON.parse);
    assert.equal(list[1].commit, earlier);
    assert.equal(list[1].count, 2);
    assert.equal(list[1].mount.parentCommit, base.pin);
    assert.equal(list[1].objects[0].status, "verified");
  }
  const scan = run("scan", ...args);
  assert.ok(scan.includes(earlier));
  assert.match(scan, /1 LFS verified/);
});
test("ambiguous module selections are rejected before scanning", () => {
  for (const args of [
    ["--module=x:y:z", "x=a"],
    ["--module=x:x:z", "x=a"],
    ["--module=x:y:z", "x@refs/heads/main=a", "y=b"],
    ["--module=x:y:z", "--module=y:x:z", "x=a", "y=b"],
  ])
    assert.throws(() => selections(args));
});

test("initialized module gitfiles stay within the parent administrative directory", (t) => {
  const { repo } = fixture(t),
    parent = repo("shop"),
    child = repo("billing");
  child.write("x.ts", "export const x = 1");
  const revision = child.commit();
  parent.write("main.ts", "export {}");
  parent.git("add", ".");
  parent.git(
    "update-index",
    "--add",
    "--cacheinfo",
    "160000," + revision + ",modules/billing",
  );
  parent.git("commit", "-qm", "module");
  const mount = join(parent.cwd, "modules", "billing");
  mkdirSync(mount, { recursive: true });
  const admin = join(parent.cwd, ".git", "modules", "billing");
  cpSync(join(child.cwd, ".git"), admin, { recursive: true });
  writeFileSync(join(mount, ".git"), "gitdir: ../../.git/modules/billing\n");
  const selection = bindModule(
    { id: "billing", root: mount },
    { parent: "shop", path: "modules/billing" },
    { ...parent.selection, pin: parent.git("rev-parse", "HEAD") },
  );
  assert.equal(pin(selection).commit, revision);
  writeFileSync(
    join(mount, ".git"),
    "gitdir: " + join(child.cwd, ".git") + "\n",
  );
  assert.throws(() => pin(selection), /outside parent/);
});

test("nested modules preserve exact commits, parent exclusions and resume through workers", (t) => {
  const { repo, run } = fixture(t);
  const root = repo("root"),
    child = repo("child"),
    leaf = repo("leaf");
  function link(repo, path, sha) {
    repo.git(
      "update-index",
      "--add",
      "--cacheinfo",
      "160000," + sha + "," + path,
    );
    repo.git("commit", "-qm", "link");
    return repo.git("rev-parse", "HEAD");
  }
  leaf.write("private.ts", "export const token=0");
  leaf.write("value.ts", "export const value=1");
  const first = leaf.commit();
  const middle = link(child, "lib/leaf", first);
  const top = link(root, "modules/child", middle);
  leaf.write("other.ts", "export const changed=1");
  link(child, "lib/leaf", leaf.commit());
  const args = [
    "leaf=" + leaf.cwd,
    "child=" + child.cwd,
    "root=" + root.cwd,
    "--module=leaf:child:lib/leaf",
    "--module=child:root:modules/child",
  ];
  assert.deepEqual(
    selections(args).ordered.map((x) => x.id),
    ["root", "child", "leaf"],
  );
  const parent = bindModule(
    child.selection,
    { parent: "root", path: "modules/child" },
    { ...root.selection, pin: top },
  );
  const binding = { parent: "child", path: "lib/leaf" };
  const previous = process.env.REPORBIS_EXCLUDE;
  try {
    process.env.REPORBIS_EXCLUDE = '["modules/child/lib/leaf/private.ts"]';
    const q = new SnapshotQueue(":memory:");
    try {
      assert.deepEqual(
        q
          .run(bindModule(leaf.selection, binding, parent))
          .report.files.map((x) => x.path),
        ["value.ts"],
      );
    } finally {
      q.close();
    }
    process.env.REPORBIS_EXCLUDE = '["modules/child/lib"]';
    assert.throws(
      () => bindModule(leaf.selection, binding, parent),
      /excluded/,
    );
  } finally {
    if (previous === undefined) delete process.env.REPORBIS_EXCLUDE;
    else process.env.REPORBIS_EXCLUDE = previous;
  }
  for (const flags of [[], ["--resume"]]) {
    const list = run("inventory", ...args, ...flags)
      .trim()
      .split(/\r?\n/)
      .map(JSON.parse);
    assert.deepEqual(
      list.map((x) => x.commit),
      [top, middle, first],
    );
    assert.deepEqual(list[2].mount.ancestors, ["modules/child"]);
    assert.equal(list[2].count, 2);
    assert.ok(!JSON.stringify(list).includes(leaf.cwd));
  }
  assert.ok(run("scan", ...args).includes(first));
  const childTree = join(root.cwd, "modules", "child");
  const leafTree = join(childTree, "lib", "leaf");
  const childAdmin = join(root.cwd, ".git", "modules", "child");
  const leafAdmin = join(childAdmin, "modules", "leaf");
  mkdirSync(leafTree, { recursive: true });
  cpSync(join(child.cwd, ".git"), childAdmin, { recursive: true });
  cpSync(join(leaf.cwd, ".git"), leafAdmin, { recursive: true });
  writeFileSync(join(childTree, ".git"), "gitdir: " + childAdmin + "\n");
  writeFileSync(join(leafTree, ".git"), "gitdir: " + leafAdmin + "\n");
  const initialized = bindModule(
    { ...child.selection, root: childTree },
    { parent: "root", path: "modules/child" },
    { ...root.selection, pin: top },
  );
  const nested = bindModule(
    { ...leaf.selection, root: leafTree },
    binding,
    initialized,
  );
  assert.equal(pin(nested).commit, first);
  writeFileSync(join(leafTree, ".git"), "gitdir: " + childAdmin + "\n");
  assert.throws(() => pin(nested), /outside parent/);
});
test("nested mappings reject duplicate locations, long cycles and unbounded depth", () => {
  const roots = ["a=a", "b=b", "c=c"];
  assert.throws(
    () => selections([...roots, "--module=a:b:s", "--module=c:b:s"]),
    /Duplicate/,
  );
  assert.throws(
    () =>
      selections([
        ...roots,
        "--module=a:b:x",
        "--module=b:c:y",
        "--module=c:a:z",
      ]),
    /Cyclic/,
  );
  assert.throws(
    () =>
      selections([
        "x0=root",
        ...Array.from({ length: 13 }, (_, i) => [
          "x" + (i + 1) + "=dir",
          "--module=x" + (i + 1) + ":x" + i + ":lib",
        ]).flat(),
      ]),
    /depth/,
  );
});
