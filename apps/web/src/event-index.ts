import type { CodeMap } from "../../api/discovery";
type Site = NonNullable<CodeMap["events"]>["sites"][number];
export type Channel = {
  broker: Site["broker"];
  channel: string;
  publishers: Site[];
  subscriptions: Site[];
};
export type EventEdge = {
  from: number;
  to: number;
  line: number;
  kind: string;
  channel: string;
  subscription: Site;
};
export function eventIndex(
  maps: Map<string, CodeMap>,
  offsets: Map<string, number>,
) {
  const groups = new Map<string, Channel>();
  let skipped = 0;
  for (const [name, map] of maps) {
    const offset = offsets.get(name);
    if (offset === undefined || !map.events) continue;
    skipped += map.events.skipped;
    for (const s of map.events.sites) {
      const key = s.broker + "/" + s.channel;
      if (!groups.has(key))
        groups.set(key, {
          broker: s.broker,
          channel: s.channel,
          publishers: [],
          subscriptions: [],
        });
      const group = groups.get(key)!;
      const sites =
        s.direction === "publish" ? group.publishers : group.subscriptions;
      sites.push({
        ...s,
        caller: s.caller + offset,
        target: s.target === undefined ? undefined : s.target + offset,
      });
    }
  }
  const links: EventEdge[] = [],
    gaps: { id: number; line: number; label: string; reason: string }[] = [];
  for (const group of groups.values()) {
    const { broker, channel, publishers, subscriptions } = group;
    const targets = subscriptions.filter((s) => s.target !== undefined);
    const limited = links.length + publishers.length * targets.length > 10000;
    for (const p of publishers) {
      const reason = limited
        ? "Message link limit reached"
        : !subscriptions.length
          ? "No subscription detected"
          : targets.length !== subscriptions.length
            ? "Unresolved consumer handler"
            : "";
      if (reason)
        gaps.push({
          id: p.caller,
          line: p.line,
          label: broker + " · " + channel,
          reason,
        });
      if (!limited)
        for (const s of targets)
          links.push({
            from: p.caller,
            to: s.target!,
            line: p.line,
            kind: broker + " candidate",
            channel,
            subscription: s,
          });
    }
  }
  return { groups: [...groups.values()], links, gaps, skipped };
}
