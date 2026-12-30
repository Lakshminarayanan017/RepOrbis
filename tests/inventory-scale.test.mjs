import { test } from "node:test";
import assert from "node:assert/strict";
import { snapshot, treeEntries } from "../apps/local/snapshot.ts";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const oid = (i) => i.toString(16).padStart(40, "0");
const row = (i, path) => "100644 blob " + oid(i) + "\t" + path + "\0";
function fake(listing, sizes) {
  return snapshot(
    {
      id: "test",
      commit: oid(42),
      gitDir: ".git",
      git(args, input) {
        if (args[0] === "ls-tree") return Buffer.from(listing);
        assert.deepEqual(args, ["cat-file", "--batch-check"]);
        return Buffer.from(sizes(input.trim().split("\n")));
      },
    },
    ["blocked"],
  );
}
test("accepted blobs share size lookups across repeated paths and batch boundaries", () => {
  const listing =
    Array.from({ length: 4097 }, (_, i) => row(i, "src/" + i + ".ts")).join(
      "",
    ) +
    row(4096, "copy.ts") +
    row(5000, "blocked/private.ts") +
    row(5001, "vendor/x.ts");
  const batches = [];
  const report = fake(listing, (ids) => {
    batches.push(ids.length);
    return ids
      .map((id) => id + " blob " + (id === oid(4096) ? 65537 : 50) + "\n")
      .join("");
  });
  assert.deepEqual(batches, [4096, 1]);
  assert.equal(report.files.length, 4098);
  assert.equal(report.skipped.excluded, 2);
  assert.equal(report.files[0].readable, true);
  for (const f of report.files.slice(-2)) {
    assert.equal(f.size, 65537);
    assert.equal(f.readable, false);
  }
});
test("invalid Git records and mismatched size replies stop publication", () => {
  for (const raw of [
    Buffer.from("bad\0"),
    Buffer.from(row(1, "a").slice(0, -1)),
    Buffer.from([255, 0]),
  ])
    assert.throws(() => [...treeEntries(raw)]);
  for (const reply of [
    "",
    oid(1) + " missing\n",
    oid(2) + " blob 1\n",
    oid(1) + " blob -1\n",
    oid(1) + " blob 9007199254740992\n",
    oid(1) + " blob 1\nextra\n",
  ])
    assert.throws(() => fake(row(1, "a.ts"), () => reply), /Git .*size/);
});
test("a failed inventory worker does not suppress a later independent repository", () => {
  const dir = mkdtempSync(join(tmpdir(), "ro-worker-"));
  try {
    const result = spawnSync(
      process.execPath,
      [
        "--import",
        "tsx",
        "apps/local/inventory.ts",
        "--files",
        "missing=" + join(dir, "absent"),
        "valid=.",
      ],
      {
        env: { ...process.env, REPORBIS_DATA_DIR: dir, REPORBIS_EXCLUDE: "[]" },
        encoding: "utf8",
        windowsHide: true,
        timeout: 60000,
      },
    );
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /missing/);
    const report = JSON.parse(result.stdout);
    assert.equal(report.id, "valid");
    assert.ok(report.count > 0);
    assert.equal(report.files.length, report.count);
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});
