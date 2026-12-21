import type { CodeFacts } from "./discovery.ts";
export type LanguageFacts = Pick<
  CodeFacts,
  | "nodes"
  | "edges"
  | "invalid"
  | "omitted"
  | "unresolvedCalls"
  | "unresolvedImports"
  | "reasons"
  | "scopes"
> & {
  imports: { line: number; specifier: string; candidates: string[] }[];
};
export function appendGraph(facts: CodeFacts, part: LanguageFacts) {
  const offset = facts.nodes.length;
  for (const n of part.nodes) facts.nodes.push({ ...n, id: n.id + offset });
  for (const e of part.edges)
    facts.edges.push({ ...e, from: e.from + offset, to: e.to + offset });
  facts.invalid.push(...part.invalid);
  facts.omitted += part.omitted;
  facts.unresolvedCalls += part.unresolvedCalls;
  facts.unresolvedImports += part.unresolvedImports;
  Object.assign(facts.reasons, part.reasons);
  Object.assign(facts.scopes, part.scopes);
}
