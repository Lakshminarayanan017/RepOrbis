import type { CodeMap } from "../../api/discovery";
import type { Review } from "./topology";

export function lockState(map: CodeMap, pkg: string, version?: string) {
  const pin = map.pins?.[pkg];
  return typeof pin !== "string" || !version
    ? "unknown"
    : pin === version
      ? "matches"
      : "conflict";
}

export function pairCalls(
  consumer: CodeMap,
  provider: CodeMap,
  edge: Review["edges"][number],
  entry: string,
  version?: string,
) {
  if (
    !entry ||
    lockState(consumer, edge.pkg, version) === "conflict" ||
    edge.ambiguous ||
    edge.compatibility !== "compatible" ||
    consumer.truncated ||
    provider.truncated ||
    consumer.skipped.limit ||
    provider.skipped.limit
  )
    return [];
  const exports = new Map<string, number | null>();
  for (const e of provider.packageExports ?? []) {
    if (e.path !== entry) continue;
    const key = e.format + ":" + e.key;
    exports.set(key, exports.has(key) ? null : e.id);
  }
  return (consumer.packageCalls ?? []).flatMap((call) => {
    const id = exports.get(call.format + ":" + call.key);
    if (call.pkg !== edge.pkg || id == null) return [];
    const target = provider.nodes[id],
      caller = consumer.nodes[call.caller];
    return target && caller
      ? [{ caller, line: call.line, target, key: call.key }]
      : [];
  });
}
