import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runtimeEnvironment } from "../../apps/local/supervisor.ts";

const upstream = "https://github.com/microsoft/TypeScript.git";
const output =
  "validation/mark-6/typescript-" +
  new Date().toISOString().replace(/[:.]/g, "-") +
  ".json";
if (process.env.REPORBIS_EXCLUDE)
  throw Error("Use the default exclusion policy");
const directory = mkdtempSync(join(tmpdir(), "ro-public-history-"));
const checkout = join(directory, "upstream");
const env = {
  ...runtimeEnvironment(),
  GIT_TERMINAL_PROMPT: "0",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
  GIT_ALLOW_PROTOCOL: "https",
};
try {
  console.log(
    "Downloading two revisions of microsoft/TypeScript without a working tree...",
  );
  execFileSync(
    "git",
    [
      "-c",
      "http.followRedirects=false",
      "clone",
      "--no-checkout",
      "--template=",
      "--depth=2",
      "--no-tags",
      upstream,
      checkout,
    ],
    { env, windowsHide: true, stdio: "inherit", timeout: 600000 },
  );
  console.log(
    "Checking both revisions against Git and rebuilding each inventory...",
  );
  execFileSync(
    process.execPath,
    [
      "--import",
      "tsx",
      fileURLToPath(new URL("./history-parity.mjs", import.meta.url)),
      output,
      checkout,
    ],
    { env, windowsHide: true, stdio: "inherit", timeout: 600000 },
  );
  console.log("Report saved to", output);
} catch (error) {
  console.error(
    "Large repository verification did not finish",
    error.code ?? error.status,
  );
  process.exitCode = 1;
} finally {
  rmSync(directory, { recursive: true, force: true, maxRetries: 5 });
}
