import { eventCollector } from "./events.mjs";
import { schemaFacts } from "./schema.mjs";
import ts from "typescript";
import { contracts, prismaAccess } from "./contracts.mjs";
import { fetchSignature } from "./framework.mjs";
import { workerData, parentPort } from "node:worker_threads";
import { posix } from "node:path";
import { commonJS } from "./commonjs.mjs";
import { importedCall, exportedFunctions } from "./package-calls.mjs";
import { packageRoot, scopeOf, expressBindings } from "./framework.mjs";

// Resolve exclusively against this revision. Never load project config or plugins.
export function extract(
  files,
  paths = files.map((f) => f.path),
  documents = [],
  schemas = [],
) {
  const database = [];
  // An unreadable higher-priority module must not silently redirect to a sibling.
  const known = new Set(paths.map((p) => "/" + p));
  const sources = new Map(),
    invalid = [];
  for (const { path, text } of files) {
    const file = ts.createSourceFile(
      "/" + path,
      text,
      {
        languageVersion: ts.ScriptTarget.Latest,
        // The custom host returns pre-parsed files. Apply module isolation
        // during parsing so unrelated scripts cannot share global bindings.
        setExternalModuleIndicator: ts.getSetExternalModuleIndicator({
          moduleDetection: ts.ModuleDetectionKind.Force,
        }),
      },
      true,
    );
    if (file.parseDiagnostics.length) invalid.push(path);
    else sources.set(file.fileName, file);
  }
  const options = {
    allowJs: true,
    checkJs: true,
    noLib: true,
    noEmit: true,
    types: [],
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.Preserve,
    moduleDetection: ts.ModuleDetectionKind.Force,
  };
  const host = {
    getSourceFile: (path) => sources.get(path),
    getDefaultLibFileName: () => "",
    writeFile: () => {},
    getCurrentDirectory: () => "/",
    getCanonicalFileName: (p) => p,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => "\n",
    fileExists: (path) => known.has(path),
    readFile: (path) => sources.get(path)?.text,
  };
  const resolve = (name, from) =>
    /^\.\.?(?:\/|$)/.test(name)
      ? ts.resolveModuleName(name, from, options, host).resolvedModule
      : undefined;
  host.resolveModuleNames = (names, from) =>
    names.map((name) => resolve(name, from));
  const program = ts.createProgram([...sources.keys()], options, host);
  const checker = program.getTypeChecker();
  // A static declaration is evidence of a type-level link only. Do not
  // choose between overloads, unions or possible runtime implementations.
  function callSymbol(call, expr) {
    if (ts.isIdentifier(expr)) return checker.getSymbolAtLocation(expr);
    if (
      !(
        ts.isPropertyAccessExpression(expr) ||
        (ts.isElementAccessExpression(expr) &&
          ts.isStringLiteral(expr.argumentExpression))
      ) ||
      call.questionDotToken ||
      expr.questionDotToken
    )
      return;
    const receiver = checker.getTypeAtLocation(expr.expression);
    if (
      receiver.isUnionOrIntersection() ||
      receiver.flags &
        (ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.TypeParameter)
    )
      return;
    const key = ts.isPropertyAccessExpression(expr)
      ? expr.name
      : expr.argumentExpression;
    const symbol = checker.getSymbolAtLocation(key);
    const member = checker.getPropertyOfType(receiver, key.text);
    if (
      !symbol ||
      !member ||
      symbol.declarations?.length !== 1 ||
      member.declarations?.length !== 1 ||
      symbol.declarations[0] !== member.declarations[0]
    )
      return;
    return symbol;
  }
  const nodes = [],
    edges = [],
    ids = new Map();
  const cjs = commonJS(checker, sources, resolve, ids);
  const events = eventCollector(checker, cjs, ids, nodes);
  const route = expressBindings(checker, cjs, ids, nodes);
  const packages = [];
  const packageCalls = [];
  const requests = [];
  const nested = new Set(
    paths
      .filter((p) => p.endsWith("/package.json"))
      .map((p) => p.slice(0, -13)),
  );
  function nestedPackage(path) {
    for (
      let dir = posix.dirname(path);
      dir !== "." && dir !== "/";
      dir = posix.dirname(dir)
    )
      if (nested.has(dir)) return true;
    return false;
  }
  const scopes = {};
  function tally(file, key) {
    const scope = scopeOf(file.fileName.slice(1));
    (scopes[scope] ??= { resolved: 0, unresolved: 0 })[key]++;
  }
  const reasons = {};
  function miss(reason, file, line) {
    unresolvedCalls++;
    tally(file, "unresolved");
    const group = (reasons[reason] ??= { count: 0, examples: [] });
    group.count++;
    if (group.examples.length < 3)
      group.examples.push({ file: file.fileName.slice(1), line });
  }
  let omitted = 0,
    unresolvedCalls = 0,
    unresolvedImports = 0;
  function add(node, kind, name, file, line) {
    if (nodes.length >= 10000) {
      omitted++;
      return;
    }
    const id = nodes.length;
    ids.set(node, id);
    nodes.push({ id, kind, name: name.slice(0, 160), file, line });
    return id;
  }
  function edge(from, to, kind, line) {
    if (edges.length >= 22000) {
      omitted++;
      return false;
    }
    edges.push({ from, to, kind, line });
    return true;
  }
  const lineOf = (file, node) =>
    file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
  // Record the callable binding only. Never interpret or retain the body.
  function constructedFunction(decl) {
    const init = decl.initializer;
    return (
      !!(decl.parent.flags & ts.NodeFlags.Const) &&
      ts.isNewExpression(init) &&
      ts.isIdentifier(init.expression) &&
      init.expression.text === "Function" &&
      !checker.getSymbolAtLocation(init.expression)?.declarations?.length &&
      init.arguments?.every((arg) => ts.isStringLiteralLike(arg))
    );
  }
  for (const file of sources.values())
    add(file, "file", posix.basename(file.fileName), file.fileName.slice(1), 1);
  for (const file of sources.values()) {
    function collect(node, owner) {
      let next = owner;
      const inline =
        (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) &&
        !ids.has(node);
      const parent = node.parent;
      const callback =
        inline &&
        ts.isCallExpression(parent) &&
        parent.arguments.includes(node);
      const assigned =
        inline &&
        ts.isBinaryExpression(parent) &&
        parent.right === node &&
        ts.isPropertyAccessExpression(parent.left)
          ? parent.left.name
          : inline &&
              (ts.isPropertyAssignment(parent) ||
                ts.isPropertyDeclaration(parent))
            ? parent.name
            : undefined;
      const kind = ts.isClassDeclaration(node)
        ? "class"
        : ts.isMethodDeclaration(node)
          ? "method"
          : ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)
            ? "type"
            : ts.isFunctionDeclaration(node) ||
                (ts.isFunctionExpression(node) && !ids.has(node))
              ? "function"
              : ts.isVariableDeclaration(node) &&
                  node.initializer &&
                  (ts.isArrowFunction(node.initializer) ||
                    ts.isFunctionExpression(node.initializer) ||
                    constructedFunction(node))
                ? "function"
                : "";
      if (inline) {
        const { line, character } = file.getLineAndCharacterOfPosition(
          node.getStart(file),
        );
        const callee = callback ? parent.expression : undefined;
        const hint =
          callee &&
          (ts.isIdentifier(callee)
            ? callee
            : ts.isPropertyAccessExpression(callee)
              ? callee.name
              : undefined);
        const label =
          node.name?.text ??
          (assigned && ts.isIdentifier(assigned) ? assigned.text : undefined) ??
          (hint?.text ?? (callback ? "callback" : "anonymous")) +
            " @" +
            (line + 1) +
            "." +
            (character + 1);
        const child = add(
          node,
          callback ? "callback" : "function",
          label,
          file.fileName.slice(1),
          line + 1,
        );
        if (child !== undefined) {
          edge(owner, child, "defines", line + 1);
          if (
            assigned &&
            (ts.isPropertyAssignment(parent) ||
              ts.isPropertyDeclaration(parent))
          )
            ids.set(parent, child);
          next = child;
        }
      } else if (kind && node.name && ts.isIdentifier(node.name)) {
        const line = lineOf(file, node);
        const id = add(
          node,
          kind,
          node.name.text,
          file.fileName.slice(1),
          line,
        );
        if (id !== undefined) {
          edge(owner, id, "defines", line);
          next = id;
          if (ts.isVariableDeclaration(node)) ids.set(node.initializer, id);
        }
      }
      ts.forEachChild(node, (child) => collect(child, next));
    }
    collect(file, ids.get(file));
  }
  for (const file of sources.values()) {
    const root = ids.get(file);
    function connect(node, owner) {
      const here =
        ids.get(node) ?? (ts.isFunctionLike(node) ? undefined : owner);
      const req =
        cjs.isRequire(node) &&
        node.arguments.length === 1 &&
        ts.isStringLiteral(node.arguments[0]);
      const literal = req
        ? node.arguments[0]
        : ts.isImportDeclaration(node) || ts.isExportDeclaration(node)
          ? node.moduleSpecifier
          : undefined;
      if (literal && ts.isStringLiteral(literal)) {
        const pkg = packageRoot(literal.text);
        if (pkg) {
          const typeOnly = ts.isExportDeclaration(node)
            ? node.isTypeOnly
            : ts.isImportDeclaration(node) && node.importClause?.isTypeOnly;
          if (packages.length < 3000)
            packages.push({
              pkg,
              file: root,
              line: lineOf(file, node),
              kind: req
                ? "require"
                : typeOnly
                  ? "type-only"
                  : ts.isExportDeclaration(node)
                    ? "re-export"
                    : "import",
            });
          else omitted++;
        }
        const resolved = resolve(literal.text, file.fileName);
        const target =
          resolved && ids.get(sources.get(resolved.resolvedFileName));
        if (target === undefined) unresolvedImports++;
        else
          edge(
            root,
            target,
            req ? "require candidate" : "imports",
            lineOf(file, node),
          );
      } else if (ts.isCallExpression(node)) {
        const line = lineOf(file, node);
        if (here !== undefined) events.collect(node, here, line);
        const registration = route(node);
        const access = prismaAccess(node, checker);
        if (access && here !== undefined) {
          if (database.length < 3000)
            database.push({ ...access, caller: here, line });
          else omitted++;
        }
        const signature = fetchSignature(node, checker);
        if (signature && here !== undefined) {
          if (requests.length < 3000)
            requests.push({ caller: here, signature, line });
          else omitted++;
        }
        if (registration) {
          const endpoint = add(
            node,
            "route",
            registration.label,
            file.fileName.slice(1),
            line,
          );
          if (endpoint !== undefined) {
            edge(root, endpoint, "route candidate", line);
            for (const handler of registration.targets)
              edge(endpoint, handler, "handler candidate", line);
          }
        }
        const expr = ts.skipParentheses(node.expression);
        if (
          here !== undefined &&
          !node.questionDotToken &&
          !nestedPackage(nodes[here].file)
        ) {
          const source = importedCall(expr, checker, cjs);
          if (source) {
            if (packageCalls.length < 3000)
              packageCalls.push({ ...source, caller: here, line });
            else omitted++;
          }
        }
        const ref = cjs.required(expr);
        if (here === undefined) miss("Unrepresented caller", file, line);
        else if (ref) {
          const target = cjs.target(ref);
          if (
            target !== undefined &&
            ["function", "method"].includes(nodes[target].kind) &&
            edge(here, target, "call candidate", line)
          )
            miss("CommonJS candidate", file, line);
          else miss(ref.reason, file, line);
        } else {
          const result = resolveCall(node, expr);
          if (typeof result === "number") {
            if (!edge(here, result, "calls", line))
              miss("Graph limit", file, line);
            else tally(file, "resolved");
          } else miss(result, file, line);
        }
      }
      ts.forEachChild(node, (child) => connect(child, here));
    }
    connect(file, root);
  }
  function resolveCall(call, expr) {
    if (cjs.isRequire(call)) return "Dynamic require";
    if (ts.isFunctionExpression(expr) || ts.isArrowFunction(expr))
      return ids.get(expr) ?? "Graph limit";
    if (
      ts.isElementAccessExpression(expr) &&
      !ts.isStringLiteral(expr.argumentExpression)
    )
      return "Computed property";
    if (ts.isCallExpression(expr)) return "Returned callable";
    if (call.questionDotToken || expr.questionDotToken) return "Optional call";
    let sym = callSymbol(call, expr);
    for (let depth = 0; depth < 8; depth++) {
      if (sym?.flags & ts.SymbolFlags.Alias)
        sym = checker.getAliasedSymbol(sym);
      if (!sym?.declarations?.length) {
        if (ts.isPropertyAccessExpression(expr)) {
          if (ts.isCallExpression(expr.expression)) return "Unresolved chain";
          return "Unknown receiver or member";
        }
        if (
          ts.isIdentifier(expr) &&
          scopeOf(call.getSourceFile().fileName) === "Tests" &&
          /^(it|describe|before|after|beforeEach|afterEach|test|suite)$/.test(
            expr.text,
          )
        )
          return "Unbound test hook";
        return "Unbound identifier";
      }
      if (sym.declarations.length !== 1) return "Multiple declarations";
      const d = sym.declarations[0];
      if (ts.isParameter(d)) return "Parameter or injected function";
      if (ts.isBindingElement(d)) {
        const decl = d.parent.parent;
        const key = d.propertyName ?? d.name;
        if (
          !ts.isObjectBindingPattern(d.parent) ||
          !ts.isVariableDeclaration(decl) ||
          !decl.initializer ||
          !(decl.parent.flags & ts.NodeFlags.Const) ||
          d.initializer ||
          d.dotDotDotToken ||
          !(ts.isIdentifier(key) || ts.isStringLiteral(key))
        )
          return "Ambiguous destructuring";
        // TypeScript can collapse structurally compatible conditional branches
        // to one type. Require a single object literal as the source.
        let origin = ts.skipParentheses(decl.initializer);
        if (ts.isIdentifier(origin)) {
          const bindings = checker.getSymbolAtLocation(origin)?.declarations;
          const source = bindings?.length === 1 && bindings[0];
          if (
            !source ||
            !ts.isVariableDeclaration(source) ||
            !(source.parent.flags & ts.NodeFlags.Const) ||
            !source.initializer
          )
            return "Unknown destructured receiver";
          origin = ts.skipParentheses(source.initializer);
        }
        if (
          !ts.isObjectLiteralExpression(origin) ||
          origin.properties.some(
            (p) =>
              ts.isSpreadAssignment(p) ||
              (p.name && ts.isComputedPropertyName(p.name)),
          )
        )
          return "Ambiguous destructuring";
        const type = checker.getTypeAtLocation(origin);
        if (
          type.isUnionOrIntersection() ||
          type.flags &
            (ts.TypeFlags.Any |
              ts.TypeFlags.Unknown |
              ts.TypeFlags.TypeParameter)
        )
          return "Unknown destructured receiver";
        sym = checker.getPropertyOfType(type, key.text);
        if (!sym || sym.flags & ts.SymbolFlags.Optional)
          return "Unknown destructured member";
        continue;
      }
      if (ts.isVariableDeclaration(d)) {
        if (!(d.parent.flags & ts.NodeFlags.Const)) return "Mutable binding";
        if (
          d.initializer &&
          (ts.isIdentifier(d.initializer) ||
            ts.isPropertyAccessExpression(d.initializer) ||
            ts.isElementAccessExpression(d.initializer))
        ) {
          sym = callSymbol(call, d.initializer);
          continue;
        }
      }
      if (ts.isPropertyAssignment(d) && ts.isIdentifier(d.initializer)) {
        sym = checker.getSymbolAtLocation(d.initializer);
        continue;
      }
      if (ts.isShorthandPropertyAssignment(d)) {
        sym = checker.getShorthandAssignmentValueSymbol(d);
        continue;
      }
      const target = ids.get(d);
      if (
        target !== undefined &&
        (((ts.isMethodDeclaration(d) ||
          ts.isFunctionDeclaration(d) ||
          ts.isFunctionExpression(d)) &&
          d.body) ||
          ((ts.isVariableDeclaration(d) ||
            ts.isPropertyAssignment(d) ||
            ts.isPropertyDeclaration(d)) &&
            nodes[target].kind === "function"))
      )
        return target;
      return "No unique implementation";
    }
    return "Alias depth limit";
  }
  return {
    nodes,
    edges,
    invalid,
    omitted,
    unresolvedCalls,
    unresolvedImports,
    reasons,
    scopes,
    packages,
    packageCalls,
    requests,
    database,
    events: events.finish(),
    contracts: contracts(documents),
    schema: schemaFacts(schemas),
    packageExports: exportedFunctions(sources, ids, nodes, cjs).filter(
      (e) => !nestedPackage(e.path),
    ),
  };
}
if (parentPort)
  parentPort.postMessage(
    extract(
      workerData.files,
      workerData.paths,
      workerData.documents,
      workerData.schemas,
    ),
  );
