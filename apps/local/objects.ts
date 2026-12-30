import { createHash } from "node:crypto";
import {
  closeSync,
  fstatSync,
  lstatSync,
  openSync,
  readSync,
  realpathSync,
} from "node:fs";
import { join } from "node:path";
import { parseLfs } from "../worker/inventory.ts";

export type LfsResult =
  | { status: "verified"; bytes: Buffer }
  | { status: "missing" | "invalid" | "over-budget" | "unsafe" };

// The pointer chooses only a validated digest. Never use a configured URL,
// a worktree file, git-lfs, or a filter program to supply its contents.
export function localObjects(gitDir: string) {
  let remaining = 32 * 1024 * 1024;
  return (text: string, limit: number): LfsResult => {
    const pointer = parseLfs(text);
    if (!pointer) return { status: "invalid" };
    const { oid, size } = pointer;
    if (!Number.isSafeInteger(size) || size > limit || size > remaining)
      return { status: "over-budget" };
    let path = gitDir;
    let fd: number | undefined;
    try {
      for (const part of [
        "lfs",
        "objects",
        oid.slice(0, 2),
        oid.slice(2, 4),
        oid,
      ]) {
        path = join(path, part);
        const st = lstatSync(path);
        if (
          st.isSymbolicLink() ||
          (part === oid ? !st.isFile() : !st.isDirectory())
        )
          return { status: "unsafe" };
      }
      if (realpathSync(path) !== path) return { status: "unsafe" };
      fd = openSync(path, "r");
      const st = fstatSync(fd);
      if (!st.isFile() || st.size !== size) return { status: "invalid" };
      remaining -= size;
      const bytes = Buffer.alloc(size);
      let offset = 0;
      while (offset < size) {
        const got = readSync(fd, bytes, offset, size - offset, null);
        if (!got) return { status: "invalid" };
        offset += got;
      }
      if (
        fstatSync(fd).size !== size ||
        createHash("sha256").update(bytes).digest("hex") !== oid
      )
        return { status: "invalid" };
      return { status: "verified", bytes };
    } catch (error) {
      return {
        status:
          (error as NodeJS.ErrnoException).code === "ENOENT"
            ? "missing"
            : "unsafe",
      };
    } finally {
      if (fd !== undefined) closeSync(fd);
    }
  };
}
