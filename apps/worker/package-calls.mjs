import ts from "typescript";
import { packageRoot } from "./framework.mjs";

// Follow lexical bindings, never a text match on the local spelling.
export function importedCall(expr, checker, cjs) {
  const member = ts.isPropertyAccessExpression(expr)
    ? expr.name.text
    : undefined;
  const receiver = member ? expr.expression : expr;
  if (!ts.isIdentifier(receiver) || expr.questionDotToken) return;
  const ds = checker.getSymbolAtLocation(receiver)?.declarations;
  if (ds?.length !== 1) return;
  const d = ds[0];
  let spec, key, format;
  if (
    ts.isImportSpecifier(d) ||
    ts.isNamespaceImport(d) ||
    ts.isImportClause(d)
  ) {
    const clause = ts.isImportSpecifier(d)
      ? d.parent.parent
      : ts.isNamespaceImport(d)
        ? d.parent
        : d;
    if (clause.isTypeOnly || (ts.isImportSpecifier(d) && d.isTypeOnly)) return;
    if (ts.isNamespaceImport(d) ? !member : !!member) return;
    spec = clause.parent.moduleSpecifier;
    key = ts.isImportSpecifier(d)
      ? (d.propertyName ?? d.name).text
      : (member ?? "default");
    format = "esm";
  } else {
    const binding = ts.isBindingElement(d);
    if (
      binding &&
      (!ts.isObjectBindingPattern(d.parent) ||
        d.initializer ||
        d.dotDotDotToken ||
        member)
    )
      return;
    const decl = binding ? d.parent.parent : d;
    if (
      !ts.isVariableDeclaration(decl) ||
      !(decl.parent.flags & ts.NodeFlags.Const) ||
      !decl.initializer ||
      !cjs.isRequire(decl.initializer) ||
      decl.initializer.arguments.length !== 1
    )
      return;
    const name = binding ? (d.propertyName ?? d.name) : undefined;
    if (name && !ts.isIdentifier(name)) return;
    spec = decl.initializer.arguments[0];
    key = name?.text ?? member ?? "";
    format = "cjs";
  }
  if (
    !ts.isStringLiteral(spec) ||
    packageRoot(spec.text) !== spec.text ||
    key.length > 160
  )
    return;
  return { pkg: spec.text, key, format };
}

export function exportedFunctions(sources, ids, nodes, cjs) {
  const results = [];
  for (const file of sources.values()) {
    const path = file.fileName.slice(1);
    function record(key, format, id) {
      if (
        key.length <= 160 &&
        id !== undefined &&
        ["function", "method"].includes(nodes[id].kind)
      )
        results.push({ path, key, format, id });
    }
    for (const stmt of file.statements) {
      if (!stmt.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword))
        continue;
      if (ts.isFunctionDeclaration(stmt) && stmt.name && stmt.body)
        record(
          stmt.modifiers.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)
            ? "default"
            : stmt.name.text,
          "esm",
          ids.get(stmt),
        );
      if (
        ts.isVariableStatement(stmt) &&
        stmt.declarationList.flags & ts.NodeFlags.Const
      )
        for (const d of stmt.declarationList.declarations)
          if (ts.isIdentifier(d.name)) record(d.name.text, "esm", ids.get(d));
    }
    for (const key of cjs.keys(file))
      record(key, "cjs", cjs.target({ path: file.fileName, key }));
  }
  return results;
}
