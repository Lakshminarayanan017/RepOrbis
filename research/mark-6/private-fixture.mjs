import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { stringify } from "yaml";

const marker = "export const sampleTotal = 42;\n";
// This function also runs verbatim inside the standalone workflow.
export async function probe(env, request, expected) {
  const {
    GITHUB_REPOSITORY: repo,
    GITHUB_REPOSITORY_ID: id,
    GITHUB_SHA: pin,
    ACCESS: mode,
    FIXTURE_TOKEN: token,
  } = env;
  function check(ok) {
    if (!ok) throw Error("Fixture verification failed");
  }
  check(
    /^[a-zA-Z0-9-]+\/reporbis-permission-lab$/.test(repo) &&
      /^[1-9]\d*$/.test(id) &&
      /^[a-f0-9]{40}$/.test(pin) &&
      token &&
      ["reader", "limited"].includes(mode),
  );
  const base = "https://api.github.com/repos/" + repo;
  const signal = AbortSignal.timeout(20000);
  async function get(path, authenticated = true) {
    const response = await request(base + path, {
      signal,
      redirect: "error",
      cache: "no-store",
      headers: {
        Accept: "application/vnd.github+json",
        ...(authenticated ? { Authorization: "Bearer " + token } : {}),
      },
    });
    check(!response.redirected);
    return response;
  }
  async function metadata() {
    const response = await get("");
    check(response.status === 200);
    const data = await response.json();
    check(
      Number.isSafeInteger(data.id) &&
        String(data.id) === id &&
        data.full_name === repo &&
        data.private === true &&
        data.visibility === "private" &&
        data.fork === false &&
        !data.archived,
    );
  }
  await metadata();
  const path = "/contents/sample.ts?ref=" + pin;
  const anonymous = await get(path, false);
  check(anonymous.status === 404);
  const result = await get(path);
  if (mode === "reader") {
    check(result.status === 200);
    const file = await result.json();
    check(
      file.type === "file" &&
        file.path === "sample.ts" &&
        file.encoding === "base64" &&
        file.size === Buffer.byteLength(expected) &&
        file.content.replace(/\n/g, "") ===
          Buffer.from(expected).toString("base64"),
    );
  } else {
    check(
      result.status === 403 &&
        Number(result.headers.get("x-ratelimit-remaining")) > 0 &&
        !result.headers.has("retry-after"),
    );
    check(
      (await result.json()).message ===
        "Resource not accessible by integration",
    );
  }
  await metadata();
  return mode;
}

// Only the dedicated manual job supplies its own ephemeral token.
export async function revokeProbe(env, request, expected) {
  if (
    env.GITHUB_ACTIONS !== "true" ||
    env.GITHUB_EVENT_NAME !== "workflow_dispatch" ||
    env.GITHUB_JOB !== "revoke" ||
    env.ACCESS !== "reader"
  )
    throw Error("Unexpected context");
  await probe(env, request, expected);
  const base = "https://api.github.com";
  const options = {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer " + env.FIXTURE_TOKEN,
    },
  };
  const revoked = await request(base + "/installation/token", {
    ...options,
    method: "DELETE",
  });
  if (revoked.status !== 204 || revoked.redirected)
    throw Error("Revocation unconfirmed");
  const repo = base + "/repos/" + env.GITHUB_REPOSITORY;
  for (const url of [
    repo + "/contents/sample.ts?ref=" + env.GITHUB_SHA,
    repo,
  ]) {
    const response = await request(url, options);
    if (response.redirected || response.status !== 401)
      throw Error("Revocation unconfirmed");
  }
}

export function revocationWorkflow() {
  return stringify(
    {
      name: "RepOrbis token revocation",
      on: { workflow_dispatch: {} },
      permissions: {},
      jobs: {
        revoke: {
          "runs-on": "ubuntu-24.04",
          "timeout-minutes": 3,
          permissions: { contents: "read" },
          steps: [
            {
              name: "Verify read, revoke this job token and require two denials",
              shell: "bash",
              env: { ACCESS: "reader", FIXTURE_TOKEN: "${{ github.token }}" },
              run: `node --input-type=module <<'NODE'
${probe.toString()}
${revokeProbe.toString()}
try {
 await revokeProbe(process.env,fetch,${JSON.stringify(marker)});
 console.log("Read passed, token revoked, file and metadata denied");
} catch {
 console.error("Revocation check failed or inconclusive");
 process.exitCode=1;
}
NODE
`,
            },
          ],
        },
      },
    },
    { lineWidth: 0 },
  );
}

export function workflow() {
  const jobs = {};
  for (const mode of ["reader", "limited"]) {
    jobs[mode] = {
      "runs-on": "ubuntu-24.04",
      "timeout-minutes": 3,
      permissions: mode === "reader" ? { contents: "read" } : {},
      ...(mode === "limited" ? { needs: "reader" } : {}),
      steps: [
        {
          name: "Check synthetic fixture permissions",
          shell: "bash",
          env: { ACCESS: mode, FIXTURE_TOKEN: "${{ github.token }}" },
          run: `node --input-type=module <<'NODE'
${probe.toString()}
try {
  const mode=await probe(process.env,fetch,${JSON.stringify(marker)});
  console.log(mode+" passed");
} catch {
  console.error("Permission check inconclusive or failed");
  process.exitCode=1;
}
NODE
`,
        },
      ],
    };
  }
  return stringify(
    {
      name: "RepOrbis synthetic permission check",
      on: { workflow_dispatch: {} },
      permissions: {},
      jobs,
    },
    { lineWidth: 0 },
  );
}

export function prepare() {
  const dir = mkdtempSync(join(tmpdir(), "reporbis-permission-lab-"));
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)),
  );
  Object.assign(env, {
    GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
  });
  const git = (...args) =>
    execFileSync("git", args, { cwd: dir, env, stdio: "pipe" });
  git("init", "--template=", "-b", "main");
  mkdirSync(join(dir, ".github", "workflows"), { recursive: true });
  writeFileSync(join(dir, "sample.ts"), marker);
  writeFileSync(
    join(dir, ".github", "workflows", "permissions.yml"),
    workflow(),
  );
  writeFileSync(
    join(dir, ".github", "workflows", "revocation.yml"),
    revocationWorkflow(),
  );
  git(
    "add",
    "--",
    "sample.ts",
    ".github/workflows/permissions.yml",
    ".github/workflows/revocation.yml",
  );
  git(
    "-c",
    "user.name=RepOrbis Fixture",
    "-c",
    "user.email=fixture@example.invalid",
    "commit",
    "-m",
    "Add synthetic permission checks",
  );
  return dir;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(prepare());
