import ts from "typescript";
import { packageRoot } from "./framework.mjs";

// Legacy CommonJS sometimes binds a module with var. Admit only top-level
// bindings whose other occurrences are direct calls after the declaration.
// Reject even shadowing or unrelated uses of the spelling to stay conservative.
const legacyCalls = new WeakMap();
function directVar(decl) {
  if (
    !ts.isIdentifier(decl.name) ||
    decl.parent.flags & ts.NodeFlags.BlockScoped ||
    !ts.isVariableStatement(decl.parent.parent) ||
    !ts.isSourceFile(decl.parent.parent.parent)
  )
    return false;
  const file = decl.getSourceFile();
  if (!legacyCalls.has(file)) {
    const candidates = new Map();
    for (const stmt of file.statements) {
      if (ts.isExpressionStatement(stmt) && ts.isStringLiteral(stmt.expression))
        continue;
      if (!ts.isVariableStatement(stmt)) break;
      for (const d of stmt.declarationList.declarations)
        if (ts.isIdentifier(d.name)) candidates.set(d.name.text, d);
    }
    function visit(n) {
      if (ts.isWithStatement(n) || (ts.isIdentifier(n) && n.text === "eval"))
        candidates.clear();
      if (ts.isIdentifier(n)) {
        const d = candidates.get(n.text);
        if (
          d &&
          n !== d.name &&
          (n.pos < d.end ||
            !ts.isCallExpression(n.parent) ||
            n.parent.expression !== n)
        )
          candidates.delete(n.text);
      }
      if (candidates.size) ts.forEachChild(n, visit);
    }
    visit(file);
    legacyCalls.set(file, candidates);
  }
  return legacyCalls.get(file).get(decl.name.text) === decl;
}

// Follow lexical bindings, never a text match on the local spelling.
export function importedCall(expr, checker, cjs) {
  const member = ts.isPropertyAccessExpression(expr)
    ? expr.name.text
    : undefined;
  const receiver = member ? expr.expression : expr;
  if (expr.questionDotToken || receiver.questionDotToken) return;
  let spec, key, format;
  if (cjs.isRequire(receiver)) {
    if (receiver.arguments.length !== 1) return;
    spec = receiver.arguments[0];
    key = member ?? "";
    format = "cjs";
  } else {
    if (!ts.isIdentifier(receiver)) return;
    const ds = checker.getSymbolAtLocation(receiver)?.declarations;
    if (ds?.length !== 1) return;
    const d = ds[0];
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
      if (clause.isTypeOnly || (ts.isImportSpecifier(d) && d.isTypeOnly))
        return;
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
        !decl.initializer ||
        !cjs.isRequire(decl.initializer) ||
        (!(decl.parent.flags & ts.NodeFlags.Const) && !directVar(decl)) ||
        decl.initializer.arguments.length !== 1
      )
        return;
      const name = binding ? (d.propertyName ?? d.name) : undefined;
      if (name && !ts.isIdentifier(name)) return;
      spec = decl.initializer.arguments[0];
      key = name?.text ?? member ?? "";
      format = "cjs";
    }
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
  // Keep parameter shape without names, type text, defaults or bodies.
  const signatures = new Map();
  for (const [decl, id] of ids) {
    if (!ts.isFunctionLike(decl) || !decl.parameters) continue;
    const params = decl.parameters.filter(
      (p) => !(ts.isIdentifier(p.name) && p.name.text === "this"),
    );
    const shape = params.map((p) =>
      p.dotDotDotToken
        ? "rest"
        : p.questionToken || p.initializer
          ? "optional"
          : "required",
    );
    signatures.set(
      id,
      shape.length > 32
        ? "(" + shape.length + " parameters)"
        : "(" + shape.join(", ") + ")",
    );
  }
  const results = [];
  for (const file of sources.values()) {
    const path = file.fileName.slice(1);
    function record(key, format, id) {
      if (
        key.length <= 160 &&
        id !== undefined &&
        ["function", "method"].includes(nodes[id].kind)
      )
        results.push({
          path,
          key,
          format,
          id,
          ...(signatures.has(id) ? { signature: signatures.get(id) } : {}),
        });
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
