import ts from "typescript";
import { importedCall } from "./package-calls.mjs";

function declaration(id, checker) {
  if (!id || !ts.isIdentifier(id)) return;
  const symbol = ts.isShorthandPropertyAssignment(id.parent)
    ? checker.getShorthandAssignmentValueSymbol(id.parent)
    : checker.getSymbolAtLocation(id);
  const ds = symbol?.declarations;
  if (ds?.length === 1) return ds[0];
}
function constant(id, checker) {
  const d = declaration(id, checker);
  if (
    d &&
    ts.isVariableDeclaration(d) &&
    ts.isIdentifier(d.name) &&
    d.parent.flags & ts.NodeFlags.Const
  )
    return d;
}
function options(expr) {
  if (!expr || !ts.isObjectLiteralExpression(expr)) return;
  const props = new Map();
  for (const p of expr.properties) {
    if (
      !p.name ||
      (!ts.isIdentifier(p.name) && !ts.isStringLiteral(p.name)) ||
      props.has(p.name.text) ||
      p.name.text === "__proto__"
    )
      return;
    const value = ts.isPropertyAssignment(p)
      ? p.initializer
      : ts.isShorthandPropertyAssignment(p)
        ? p.name
        : ts.isMethodDeclaration(p)
          ? p
          : undefined;
    if (!value) return;
    props.set(p.name.text, value);
  }
  return props;
}
function literal(n) {
  return n &&
    ts.isStringLiteralLike(n) &&
    /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,199}$/.test(n.text)
    ? n.text
    : undefined;
}
function method(expr) {
  if (expr && ts.isPropertyAccessExpression(expr) && !expr.questionDotToken)
    return expr.name.text;
}
function awaited(init) {
  return init &&
    ts.isAwaitExpression(init) &&
    ts.isCallExpression(init.expression) &&
    !init.expression.questionDotToken
    ? init.expression
    : undefined;
}
// Keep only literal channel names and source locations. Never inspect message
// bodies, connection arguments, credentials, headers or consumer group IDs.
export function eventCollector(checker, cjs, ids, nodes) {
  const sites = [],
    runs = new Map();
  let skipped = 0;
  function handler(n) {
    if (!n) return;
    const d = ts.isIdentifier(n) ? declaration(n, checker) : n;
    if (
      !d ||
      (ts.isVariableDeclaration(d) && !(d.parent.flags & ts.NodeFlags.Const))
    )
      return;
    const id = ids.get(d);
    if (
      id !== undefined &&
      ["function", "callback", "method"].includes(nodes[id].kind)
    )
      return id;
  }
  function collect(call, caller, line) {
    const expr = call.expression,
      op = method(expr);
    if (
      call.questionDotToken ||
      ![
        "send",
        "subscribe",
        "run",
        "sendToQueue",
        "publish",
        "consume",
      ].includes(op)
    )
      return;
    const client = constant(expr.expression, checker);
    if (!client?.initializer) return;
    const init = client.initializer;
    const [first, second] = call.arguments;
    function add(broker, direction, channel, target, binding) {
      if (!channel || sites.length >= 2000) {
        skipped++;
        return;
      }
      sites.push({ broker, direction, channel, caller, line, target, binding });
    }
    if (op === "send" || op === "subscribe" || op === "run") {
      if (
        !ts.isCallExpression(init) ||
        init.questionDotToken ||
        method(init.expression) !== (op === "send" ? "producer" : "consumer")
      )
        return;
      const kafka = constant(init.expression.expression, checker)?.initializer;
      if (!kafka || !ts.isNewExpression(kafka)) return;
      const source = importedCall(kafka.expression, checker, cjs);
      if (source?.pkg !== "kafkajs" || source.key !== "Kafka") return;
      const props = options(first);
      if (op === "run") {
        const key = props?.has("eachMessage") ? "eachMessage" : "eachBatch";
        const target =
          props?.has("eachMessage") && props.has("eachBatch")
            ? undefined
            : handler(props?.get(key));
        if (runs.has(client) || target === undefined) runs.set(client, null);
        else runs.set(client, { target, line });
        return;
      }
      if (op === "send") {
        add("Kafka", "publish", literal(props?.get("topic")));
        return;
      }
      const topics = props?.get("topics");
      if (topics && props.has("topic")) {
        skipped++;
        return;
      }
      const names =
        topics && ts.isArrayLiteralExpression(topics)
          ? topics.elements
          : [props?.get("topic")];
      for (const name of names)
        add("Kafka", "subscribe", literal(name), undefined, client);
      return;
    }
    const create = awaited(init);
    if (
      !create ||
      !["createChannel", "createConfirmChannel"].includes(
        method(create.expression),
      )
    )
      return;
    const conn = awaited(
      constant(create.expression.expression, checker)?.initializer,
    );
    if (!conn) return;
    let source = importedCall(conn.expression, checker, cjs);
    if (!source && method(conn.expression) === "connect") {
      const base = importedCall(conn.expression.expression, checker, cjs);
      if (base?.key === "default" && base.format === "esm")
        source = { pkg: base.pkg, key: "connect" };
    }
    if (source?.pkg !== "amqplib" || source.key !== "connect") return;
    if (
      op === "publish" &&
      (!first || !ts.isStringLiteralLike(first) || first.text !== "")
    ) {
      skipped++;
      return;
    }
    add(
      "RabbitMQ",
      op === "consume" ? "subscribe" : "publish",
      literal(op === "publish" ? second : first),
      op === "consume" ? handler(second) : undefined,
    );
  }
  function finish() {
    return {
      skipped,
      sites: sites.map(({ binding, ...site }) => {
        const run = runs.get(binding);
        return run ? { ...site, target: run.target, runLine: run.line } : site;
      }),
    };
  }
  return { collect, finish };
}
