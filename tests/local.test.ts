import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { scan } from "../apps/local/workspace.ts";
import { save, render } from "../apps/local/report.ts";
function setup(t: { after: (f: () => void) => void }) {
  const dir = mkdtempSync(join(tmpdir(), "ro onboarding "));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
  const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      env: {
        ...Object.fromEntries(
          Object.entries(process.env).filter(
            ([k]) => !k.toUpperCase().startsWith("GIT_"),
          ),
        ),
        GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
        GIT_CONFIG_NOSYSTEM: "1",
      },
    }).trim();
  function commit(root: string, files: Record<string, string>) {
    for (const [name, body] of Object.entries(files))
      writeFileSync(join(root, name), body);
    git(root, "add", ".");
    git(
      root,
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=lab@example.invalid",
      "commit",
      "-qm",
      "test",
    );
    return git(root, "rev-parse", "HEAD");
  }
  function repo(id: string, files: Record<string, string>) {
    const root = join(dir, id);
    mkdirSync(root);
    git(root, "init", "-q", "--template=");
    commit(root, files);
    return { root, id };
  }
  const contract = {
    "package.json": JSON.stringify({
      name: "@lab/orders",
      version: "1.0.0",
      types: "index.ts",
    }),
    "index.ts": "export interface Order { total: number }",
  };
  const api = repo("orders", contract);
  const web = repo("portal", {
    "package.json": JSON.stringify({
      name: "portal",
      dependencies: { "@lab/orders": "1.0.0" },
      scripts: { postinstall: "exit 1" },
    }),
    "price.ts":
      "import type {Order} from '@lab/orders'; export function price(o:Order){return o.total}",
    "index.ts":
      "import {price as get} from './price'; export function cart(o:Parameters<typeof get>[0]){return get(o)}",
    "notes.py": "# ignore",
    "secret.env": "NEVER_EXPORT_THIS",
  });
  return { dir, repo, contract, api, web, commit };
}
test("committed source, relative aliases, explicit package links, history and pinned replay", (t) => {
  const { dir, api, web, commit } = setup(t);
  writeFileSync(join(web.root, "price.ts"), "uncommitted edit");
  const first = scan([api, web], ["portal:orders"]);
  assert.deepEqual(first.issues, []);
  assert.equal(first.inventory[1].stack.Python, 1);
  assert.deepEqual(first.findings[0].consumers.map((c) => c[0].label).sort(), [
    "cart",
    "price",
  ]);
  assert.ok(!JSON.stringify(first).includes("NEVER_EXPORT_THIS"));
  assert.ok(!JSON.stringify(first).includes("return o.total"));
  const out = join(dir, "reports");
  save(first, out);
  commit(web.root, {
    "price.ts":
      "import type {Order} from '@lab/orders'; export function price(o:Order){return 0}",
  });
  const next = scan([web, api], ["portal:orders"]);
  assert.equal(next.findings[0].consumers.length, 0);
  assert.match(readFileSync(save(next, out), "utf8"), /2 no longer observed/);
  assert.deepEqual(
    scan([{ ...web, pin: first.pins.portal }, api], ["portal:orders"]),
    first,
  );
});
test("candidates, duplicate providers and conflicting versions cannot silently bind", (t) => {
  const { api, web, repo, contract, commit } = setup(t);
  const single = scan([web, api]);
  assert.equal(single.matches[0].status, "candidate");
  assert.equal(single.findings[0].consumers.length, 0);
  const other = repo("other", contract);
  const many = scan([api, other, web]);
  assert.ok(many.matches.every((m) => m.status === "ambiguous"));
  assert.throws(
    () => scan([api, web, other], ["portal:orders", "portal:other"]),
    /Multiple providers/,
  );
  commit(api.root, {
    "package.json": JSON.stringify({
      name: "@lab/orders",
      version: "2.0.0",
      types: "index.ts",
    }),
  });
  assert.throws(() => scan([web, api], ["portal:orders"]), /exact matching/);
  assert.throws(() => scan([web, web]), /Duplicate/);
});
test("a direct assignment is not confirmed as a field read", (t) => {
  const { api, web, commit } = setup(t);
  commit(web.root, {
    "price.ts":
      "import type {Order} from '@lab/orders'; export function price(o:Order){o.total=0}",
  });
  const result = scan([api, web], ["portal:orders"]);
  assert.deepEqual(result.issues, []);
  assert.equal(result.findings[0].consumers.length, 0);
});
test("offline report escapes project metadata and CLI accepts a path containing spaces", (t) => {
  const { dir, web, api } = setup(t);
  const result = scan([api, web]);
  result.inventory[0].packageName = "<script>alert(1)</script>";
  assert.ok(!render(result).includes("<script>"));
  const output = execFileSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "apps/local/scan.ts",
      "portal=" + web.root,
      "orders=" + api.root,
      "--link=portal:orders",
    ],
    {
      encoding: "utf8",
      env: { ...process.env, REPORBIS_DATA_DIR: join(dir, "out") },
    },
  );
  const html = readFileSync(output.split("Offline report: ")[1].trim(), "utf8");
  assert.match(html, /Order.total/);
  assert.match(html, /2 consumers/);
  assert.ok(!html.includes(dir));
});
