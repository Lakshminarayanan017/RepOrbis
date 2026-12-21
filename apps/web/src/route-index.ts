type Branch = { next: Map<string, Branch>; target?: number | null };
// A literal and a parameter can both match. Registration order is unknown.
export function routeIndex() {
  const root: Branch = { next: new Map() };
  return {
    add(signature: string, id: number) {
      let branch = root;
      for (const part of signature.split("/")) {
        const key = /^:[A-Za-z_]\w*$/.test(part) ? ":param" : part;
        if (!branch.next.has(key)) branch.next.set(key, { next: new Map() });
        branch = branch.next.get(key)!;
      }
      branch.target = branch.target === undefined ? id : null;
    },
    get(signature: string) {
      let candidates = [root];
      for (const part of signature.split("/")) {
        const next: Branch[] = [];
        for (const b of candidates) {
          const exact = b.next.get(part),
            param = part && b.next.get(":param");
          if (exact) next.push(exact);
          if (param) next.push(param);
        }
        if (!next.length) return;
        if (next.length > 256) return null;
        candidates = next;
      }
      const matched = candidates.filter((b) => b.target !== undefined);
      return matched.length > 1 ? null : matched[0]?.target;
    },
  };
}
