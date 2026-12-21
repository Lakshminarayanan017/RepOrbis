import { createRequire } from "node:module";
const semver: {
  valid(v: string): string | null;
  validRange(v: string): string | null;
  satisfies(v: string, range: string): boolean;
} = createRequire(import.meta.url)("semver");

// Retain only public version metadata. Dependency specs may contain URLs,
// local paths or credentials and must never be echoed verbatim.
export function manifestEvidence(
  pkg: Record<string, unknown>,
  names: string[],
) {
  const raw = pkg?.version;
  const version =
    typeof raw === "string" && raw.length <= 128 && semver.valid(raw)
      ? raw
      : "";
  const deps = pkg?.dependencies as Record<string, unknown> | undefined;
  const ranges: Record<string, string> = Object.create(null);
  for (const name of names) {
    const value = deps?.[name];
    if (
      typeof value === "string" &&
      value.length <= 128 &&
      value.trim() &&
      /^[a-zA-Z0-9.*^~| +<>=-]+$/.test(value) &&
      semver.validRange(value)
    )
      ranges[name] = value.trim();
  }
  const exports = pkg?.exports;
  const target =
    exports !== undefined
      ? typeof exports === "object" && exports !== null
        ? (exports as Record<string, unknown>)["."]
        : exports
      : pkg?.main === undefined
        ? "index.js"
        : pkg.main;
  const entry =
    typeof target === "string" &&
    target.length <= 300 &&
    (exports === undefined || target.startsWith("./")) &&
    /^(?:\.\/)?(?:[\w-]+\/)*[\w.-]+\.(?:js|mjs|cjs|ts|mts|cts)$/.test(target)
      ? target.replace(/^\.\//, "")
      : "";
  return { version, ranges, entry };
}
export function compatibility(version?: string, range?: string) {
  return !version || !range
    ? "unknown"
    : semver.satisfies(version, range)
      ? "compatible"
      : "incompatible";
}

// Retain only direct root versions. Never store registry URLs or lockfile text.
export function npmPins(text: string | undefined, names: Set<string>) {
  const pins: Record<string, string> = Object.create(null);
  if (!text) return pins;
  try {
    const lock = JSON.parse(text);
    if (![2, 3].includes(lock?.lockfileVersion)) return pins;
    const pkgs = lock.packages;
    const root = pkgs?.[""]?.dependencies;
    for (const name of names) {
      const item = pkgs?.["node_modules/" + name];
      const range = root?.[name],
        v = item?.version;
      if (
        !item ||
        item.link ||
        (item.name !== undefined && item.name !== name) ||
        typeof range !== "string" ||
        !range.trim() ||
        range.length > 128 ||
        typeof v !== "string" ||
        v.length > 128 ||
        !semver.valid(v) ||
        !semver.satisfies(v, range)
      )
        continue;
      pins[name] = v;
    }
  } catch {
    /* Malformed lockfiles carry no version evidence. */
  }
  return pins;
}
