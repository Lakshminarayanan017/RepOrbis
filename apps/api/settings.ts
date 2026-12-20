import { unseal } from "./windows.mjs";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function accountSettings(): NodeJS.ProcessEnv {
  const config: NodeJS.ProcessEnv = {
    GITHUB_APP_SLUG: process.env.GITHUB_APP_SLUG ?? "reporbis-local",
  };
  for (const provider of ["google", "github"]) {
    const prefix = provider.toUpperCase();
    const id = prefix + "_CLIENT_ID",
      secret = prefix + "_CLIENT_SECRET";
    if (process.env[id] || process.env[secret]) {
      config[id] = process.env[id];
      config[secret] = process.env[secret];
      continue;
    }
    if (process.platform !== "win32" || !process.env.LOCALAPPDATA) continue;
    const file = join(
      process.cwd(),
      ".env.local-secrets",
      provider + ".oauth.json",
    );
    if (!existsSync(file)) continue;
    const record = JSON.parse(readFileSync(file, "utf8"));
    config[id] = record.id;
    config[secret] = unseal(record.encrypted);
  }
  return config;
}
