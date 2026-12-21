import { parseDocument, LineCounter, isMap, isScalar } from "yaml";
import ts from "typescript";

function safe(value, limit) {
  return typeof value === "string" &&
    value.length <= limit &&
    !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value)
    ? value
    : "";
}

// Read scalar metadata and operation keys only. Avoid resolving references,
// expanding aliases or serializing request examples, schemas or servers.
export function contracts(files) {
  const specs = [],
    rejected = [];
  let omitted = 0;
  for (const { path, text } of files) {
    try {
      if (/\.json$/i.test(path)) JSON.parse(text);
      const lines = new LineCounter();
      const doc = parseDocument(text, {
        lineCounter: lines,
        prettyErrors: false,
        strict: true,
        uniqueKeys: true,
      });
      if (doc.errors.length || doc.warnings.length || !isMap(doc.contents))
        throw Error();
      const version = doc.get("openapi"),
        paths = doc.get("paths", true);
      if (
        typeof version !== "string" ||
        !/^3\.[01]\.\d+$/.test(version) ||
        !isMap(paths)
      )
        throw Error();
      const title = safe(doc.getIn(["info", "title"]), 100);
      const operations = [];
      let skipped = 0;
      for (const entry of paths.items) {
        const url = isScalar(entry.key) ? safe(entry.key.value, 140) : "";
        if (
          !isMap(entry.value) ||
          !/^\/(?!\/)[a-zA-Z0-9_./{}-]*$/.test(url) ||
          entry.value.has("$ref")
        ) {
          skipped++;
          continue;
        }
        for (const op of entry.value.items) {
          const method = isScalar(op.key) ? op.key.value : "";
          if (
            typeof method !== "string" ||
            !/^(get|post|put|patch|delete|head|options|trace)$/.test(method)
          )
            continue;
          if (!isMap(op.value) || !op.key.range || op.value.has("$ref")) {
            skipped++;
            continue;
          }
          if (operations.length >= 250) {
            omitted++;
            continue;
          }
          operations.push({
            method: method.toUpperCase(),
            path: url,
            operationId: safe(op.value.get("operationId"), 120),
            line: lines.linePos(op.key.range[0]).line,
          });
        }
      }
      specs.push({ file: path, title, version, operations, skipped });
    } catch {
      rejected.push(path);
    }
  }
  return { specs, rejected, omitted };
}

const reads = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
]);
const writes = new Set([
  "create",
  "createMany",
  "createManyAndReturn",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "delete",
  "deleteMany",
  "upsert",
]);
function unique(checker, node) {
  const ds = checker.getSymbolAtLocation(node)?.declarations;
  return ds?.length === 1 ? ds[0] : undefined;
}
export function prismaAccess(call, checker) {
  const expr = call.expression;
  if (
    !ts.isPropertyAccessExpression(expr) ||
    expr.questionDotToken ||
    call.questionDotToken
  )
    return;
  const method = expr.name.text;
  const action = reads.has(method)
    ? "read"
    : writes.has(method)
      ? "write"
      : null;
  const model = expr.expression;
  if (
    !action ||
    !ts.isPropertyAccessExpression(model) ||
    model.questionDotToken ||
    !ts.isIdentifier(model.expression) ||
    !/^\w{1,100}$/.test(model.name.text)
  )
    return;
  const client = unique(checker, model.expression);
  if (
    !client ||
    !ts.isVariableDeclaration(client) ||
    !ts.isIdentifier(client.name) ||
    !(client.parent.flags & ts.NodeFlags.Const) ||
    !client.initializer ||
    !ts.isNewExpression(client.initializer) ||
    !ts.isIdentifier(client.initializer.expression)
  )
    return;
  const spec = unique(checker, client.initializer.expression);
  if (
    !spec ||
    !ts.isImportSpecifier(spec) ||
    spec.isTypeOnly ||
    spec.parent.parent.isTypeOnly ||
    (spec.propertyName ?? spec.name).text !== "PrismaClient" ||
    spec.parent.parent.parent.moduleSpecifier.text !== "@prisma/client"
  )
    return;
  return { model: model.name.text, method, action };
}
