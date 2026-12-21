import ts from "typescript";
import { isBuiltin } from "node:module";

// Only an unshadowed global fetch with a literal same-origin path. Do not
// retain request options, query strings, bodies, hosts or headers.
export function fetchSignature(call, checker) {
  const fn = call.expression;
  if (
    !ts.isIdentifier(fn) ||
    fn.text !== "fetch" ||
    call.questionDotToken ||
    checker.getSymbolAtLocation(fn)?.declarations?.length ||
    call.arguments.length > 2
  )
    return;
  const [path, options] = call.arguments;
  if (
    !path ||
    !ts.isStringLiteralLike(path) ||
    !/^\/(?!\/)[a-zA-Z0-9_./-]{0,139}$/.test(path.text) ||
    path.text.split("/").some((p) => p === "." || p === "..")
  )
    return;
  let method = "GET",
    seen = false;
  if (options) {
    if (!ts.isObjectLiteralExpression(options)) return;
    for (const p of options.properties) {
      if (
        !ts.isPropertyAssignment(p) ||
        ts.isComputedPropertyName(p.name) ||
        p.name.text === "__proto__"
      )
        return;
      if (p.name.text !== "method") continue;
      if (seen || !ts.isStringLiteralLike(p.initializer)) return;
      seen = true;
      method = p.initializer.text.toUpperCase();
      if (!/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(method)) return;
    }
  }
  return method + " " + path.text;
}

export function packageRoot(spec) {
  if (
    !spec ||
    spec.length > 500 ||
    isBuiltin(spec) ||
    !/^(?:@[\w-][\w.-]*\/)?[\w-][\w.-]*(?:\/[\w.-]+)*$/.test(spec) ||
    spec.split("/").some((p) => p === ".." || p === ".")
  )
    return;
  return spec
    .split("/")
    .slice(0, spec.startsWith("@") ? 2 : 1)
    .join("/");
}
export function scopeOf(path) {
  if (
    /(^|\/)(__tests__|tests?|specs?|fixtures)(\/|$)|\.(test|spec)\./i.test(path)
  )
    return "Tests";
  if (/(^|\/)(examples?|benchmarks?|demos?)(\/|$)/i.test(path))
    return "Examples";
  return "Other source";
}

// Express registration evidence is distinct from an invocation of the handler.
export function expressBindings(checker, cjs, ids, nodes) {
  const declaration = (expr) => {
    const ds = checker.getSymbolAtLocation(expr)?.declarations;
    return ds?.length === 1 ? ds[0] : undefined;
  };
  function init(expr) {
    if (!ts.isIdentifier(expr)) return expr;
    const d = declaration(expr);
    return d && ts.isVariableDeclaration(d) ? d.initializer : undefined;
  }
  function fromExpress(expr) {
    const d = ts.isIdentifier(expr) && declaration(expr);
    if (
      d &&
      ts.isImportClause(d) &&
      !d.isTypeOnly &&
      d.parent.moduleSpecifier.text === "express"
    )
      return true;
    const source = init(expr);
    if (
      source &&
      cjs.isRequire(source) &&
      source.arguments.length === 1 &&
      ts.isStringLiteral(source.arguments[0]) &&
      source.arguments[0].text === "express"
    )
      return true;
    const ref = cjs.required(expr);
    const factory = nodes[cjs.target(ref)];
    return (
      factory?.name === "createApplication" && factory.file === "lib/express.js"
    );
  }
  function app(expr, depth = 0) {
    if (depth > 6) return false;
    const value = init(expr);
    if (!value || !ts.isCallExpression(value)) return false;
    const factory = value.expression;
    if (ts.isPropertyAccessExpression(factory)) {
      if (factory.name.text === "Router")
        return fromExpress(factory.expression);
      if (
        /^(get|post|put|patch|delete|head|options|all|use)$/.test(
          factory.name.text,
        ) &&
        value.arguments.length >= 2
      )
        return app(factory.expression, depth + 1);
      return false;
    }
    return fromExpress(factory);
  }
  return function registration(node) {
    const expr = node.expression;
    if (
      !ts.isPropertyAccessExpression(expr) ||
      !/^(get|post|put|patch|delete|head|options|all)$/.test(expr.name.text)
    )
      return;
    const [path, ...handlers] = node.arguments;
    if (
      !path ||
      !handlers.length ||
      !ts.isStringLiteralLike(path) ||
      !path.text.startsWith("/") ||
      path.text.length > 140 ||
      /[\u0000-\u001f\u202a-\u202e]/.test(path.text) ||
      !app(expr.expression)
    )
      return;
    const targets = [];
    for (const h of handlers) {
      const id = ids.get(ts.isIdentifier(h) ? declaration(h) : h);
      if (id !== undefined && ["function", "callback"].includes(nodes[id].kind))
        targets.push(id);
    }
    if (targets.length)
      return { label: expr.name.text.toUpperCase() + " " + path.text, targets };
  };
}
