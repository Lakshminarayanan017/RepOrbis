import ts from "typescript";

const isId = (node, name) => ts.isIdentifier(node) && node.text === name;
const member = (node, name) =>
  ts.isPropertyAccessExpression(node) && isId(node.name, name);
const moduleExports = (node) =>
  member(node, "exports") && isId(node.expression, "module");

// A require path or export assignment is evidence for a candidate only.
// Restrict traversal to static relative references and unique top-level writes.
export function commonJS(checker, sources, resolve, ids) {
  const exportsByFile = new Map();
  function local(node) {
    return checker
      .getSymbolAtLocation(node)
      ?.declarations?.some(
        (d) =>
          ts.isVariableDeclaration(d) ||
          ts.isParameter(d) ||
          ts.isFunctionDeclaration(d) ||
          ts.isImportClause(d) ||
          ts.isImportSpecifier(d) ||
          ts.isBindingElement(d) ||
          ts.isClassDeclaration(d),
      );
  }
  function isRequire(expr) {
    return (
      ts.isCallExpression(expr) &&
      isId(expr.expression, "require") &&
      !local(expr.expression)
    );
  }
  function binding(node) {
    const decls = checker.getSymbolAtLocation(node)?.declarations;
    if (decls?.length !== 1) return;
    const d = decls[0];
    if (ts.isVariableDeclaration(d)) return d.initializer;
    if (
      ts.isBindingElement(d) &&
      !d.dotDotDotToken &&
      !d.initializer &&
      ts.isObjectBindingPattern(d.parent) &&
      ts.isVariableDeclaration(d.parent.parent)
    ) {
      const key = d.propertyName ?? d.name;
      if (ts.isIdentifier(key) && d.parent.parent.initializer)
        return {
          destructured: true,
          key: key.text,
          value: d.parent.parent.initializer,
        };
    }
  }
  function required(expr, key = "", depth = 0) {
    if (!expr || depth > 6) return;
    if (isRequire(expr)) {
      const spec = expr.arguments[0];
      if (expr.arguments.length !== 1 || !ts.isStringLiteral(spec))
        return { reason: "Dynamic require" };
      if (!/^\.\.?(?:\/|$)/.test(spec.text))
        return { reason: "Package or built-in" };
      const path = resolve(
        spec.text,
        expr.getSourceFile().fileName,
      )?.resolvedFileName;
      return { path, key, reason: "Unresolved CommonJS" };
    }
    if (ts.isIdentifier(expr)) {
      const value = binding(expr);
      if (value?.destructured)
        return key ? undefined : required(value.value, value.key, depth + 1);
      return required(value, key, depth + 1);
    }
    if (ts.isPropertyAccessExpression(expr) && !key)
      return required(expr.expression, expr.name.text, depth + 1);
  }
  function exportMap(file) {
    if (exportsByFile.has(file)) return exportsByFile.get(file);
    const entries = new Map();
    function write(key, value) {
      entries.set(key, entries.has(key) ? null : value);
    }
    let replaced = false,
      linked = false,
      invalid = false;
    for (const stmt of file.statements) {
      if (
        !ts.isExpressionStatement(stmt) ||
        !ts.isBinaryExpression(stmt.expression)
      )
        continue;
      let { left, right, operatorToken } = stmt.expression;
      if (operatorToken.kind !== ts.SyntaxKind.EqualsToken) continue;
      // Both spellings keep exports and module.exports on the same object.
      if (
        ts.isBinaryExpression(right) &&
        right.operatorToken.kind === ts.SyntaxKind.EqualsToken
      ) {
        if (
          isId(left, "exports") &&
          !local(left) &&
          moduleExports(right.left)
        ) {
          left = right.left;
          right = right.right;
          linked = true;
        } else if (
          moduleExports(left) &&
          isId(right.left, "exports") &&
          !local(right.left)
        ) {
          right = right.right;
          linked = true;
        }
      }
      if (isId(left, "exports")) invalid = true;
      if (moduleExports(left) && !local(left.expression)) {
        if (replaced || entries.size) invalid = true;
        replaced = true;
        write("", right);
        if (ts.isObjectLiteralExpression(right))
          for (const item of right.properties) {
            if (!item.name || !ts.isIdentifier(item.name)) {
              invalid = true;
              continue;
            }
            write(
              item.name.text,
              ts.isPropertyAssignment(item) ? item.initializer : item,
            );
          }
      } else if (ts.isPropertyAccessExpression(left)) {
        const base = left.expression;
        if (isId(base, "exports") && !local(base)) {
          if (replaced && !linked) invalid = true;
          write(left.name.text, right);
        } else if (moduleExports(base) && !local(base.expression))
          write(left.name.text, right);
      }
    }
    if (invalid) entries.clear();
    exportsByFile.set(file, entries);
    return entries;
  }
  function target(ref, depth = 0) {
    if (!ref?.path || depth > 6) return;
    const file = sources.get(ref.path);
    if (!file) return;
    const entries = exportMap(file);
    if (!entries.has(ref.key) && ref.key) {
      const forwarded = entries.get("");
      return target(required(forwarded, ref.key), depth + 1);
    }
    const node = entries.get(ref.key);
    if (!node) return;
    const next = required(node);
    if (next) return target(next, depth + 1);
    const direct = ids.get(node);
    if (direct !== undefined) return direct;
    const symbol = ts.isShorthandPropertyAssignment(node)
      ? checker.getShorthandAssignmentValueSymbol(node)
      : ts.isIdentifier(node)
        ? checker.getSymbolAtLocation(node)
        : undefined;
    // JS function objects can acquire extra TypeScript declarations from
    // attached properties and JSDoc. Neither defines another callable value.
    const values = symbol?.declarations?.filter(
      (d) =>
        !ts.isJSDocCallbackTag(d) &&
        !(
          ts.isIdentifier(d) &&
          ts.isPropertyAccessExpression(d.parent) &&
          d.parent.expression === d
        ),
    );
    if (values?.length === 1) return ids.get(values[0]);
  }
  return {
    isRequire,
    required,
    target,
    keys: (file) => exportMap(file).keys(),
  };
}
