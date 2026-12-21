import { parentPort, workerData } from "node:worker_threads";
import { posix } from "node:path";

// Tokenize before reading declarations. Quoted text and comments cannot create calls.
function parse({ path, text }) {
  const tokens = [],
    lines = [],
    end = [],
    stack = [];
  const rx =
    /\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\[^\n]|[^"\\\n])*"|'(?:\\[^\n]|[^'\\\n])*'|\x60[^\x60]*\x60|[\p{L}_][\p{L}\p{N}_]*|:=|[^\s]/gu;
  let line = 1;
  for (const m of text.matchAll(rx)) {
    const v = m[0],
      at = line;
    line += v.split("\n").length - 1;
    if (/^\s|^\/[/*]/.test(v)) continue;
    if (
      ["'", '"', String.fromCharCode(96)].includes(v) ||
      (v === "/" && text[m.index + 1] === "*")
    )
      throw Error();
    const i = tokens.length;
    if (["(", "[", "{"].includes(v)) stack.push(i);
    if ([")", "]", "}"].includes(v)) {
      const start = stack.pop();
      if (tokens[start] !== { ")": "(", "]": "[", "}": "{" }[v]) throw Error();
      end[start] = i;
    }
    tokens.push(v);
    lines.push(at);
  }
  const t = tokens,
    id = (x) => !!x && /^[\p{L}_][\p{L}\p{N}_]*$/u.test(x);
  if (stack.length || t[0] !== "package" || !id(t[1])) throw Error();
  const unit = {
    scope: posix.dirname(path) + ":" + t[1],
    imports: [],
    methods: [],
    routes: [],
    types: [],
    skipped: 0,
  };
  const http = new Set();
  function arity(open) {
    let total = 0;
    for (let i = open + 1; i < end[open]; i++) {
      if (i === open + 1 || t[i - 1] === ",") total++;
      i = end[i] ?? i;
    }
    return total;
  }
  const str = (v) => v?.match(/^"([^"\\]+)"$/)?.[1];
  for (let i = 2; i < t.length; i++) {
    if (t[i] === "import") {
      let j = i + 1,
        limit = end[j] ?? (id(t[j]) || t[j] === "." ? j + 2 : j + 1);
      for (; j < limit; j++) {
        const spec = str(t[j]);
        if (!spec) continue;
        unit.imports.push({ specifier: spec, line: lines[j] });
        if (spec === "net/http" && ![".", "_"].includes(t[j - 1]))
          http.add(id(t[j - 1]) && t[j - 1] !== "import" ? t[j - 1] : "http");
      }
      i = limit - (end[i + 1] ? 0 : 1);
      continue;
    }
    if (t[i] === "type" && id(t[i + 1]))
      unit.types.push({ name: t[i + 1], line: lines[i + 1] });
    if (t[i] === "{") {
      i = end[i];
      continue;
    }
    if (t[i] !== "func") continue;
    let j = i + 1,
      owner = "",
      self = "";
    if (t[j] === "(") {
      self = t[j + 1];
      owner = t[end[j] - 1];
      j = end[j] + 1;
    }
    if (!id(t[j])) {
      unit.skipped++;
      continue;
    }
    const name = t[j],
      decl = lines[j++];
    if (t[j] === "[") j = end[j] + 1;
    if (t[j] !== "(") throw Error();
    const params = j;
    j = end[j] + 1;
    while (j < t.length && t[j] !== "{" && t[j] !== "func" && t[j] !== ";") {
      if (["struct", "interface"].includes(t[j]) && t[j + 1] === "{") {
        j = end[j + 1] + 1;
        continue;
      }
      j = (end[j] ?? j) + 1;
    }
    if (t[j] !== "{") {
      unit.skipped++;
      continue;
    }
    const method = { owner, name, line: decl, calls: [], arity: arity(params) };
    unit.methods.push(method);
    const local = new Set(),
      receivers = new Set(http);
    for (let k = params + 1; k < end[params]; k++)
      if (id(t[k])) local.add(t[k]);
    for (let k = j + 1; k < end[j]; k++) {
      if (t[k + 1] === ":=" || ["var", "const"].includes(t[k - 1]))
        local.add(t[k]);
      if (
        t[k + 1] === ":=" &&
        http.has(t[k + 2]) &&
        t[k + 3] === "." &&
        t[k + 4] === "NewServeMux" &&
        t[k + 5] === "("
      )
        receivers.add(t[k]);
    }
    // Reject even earlier references when a method shadows an HTTP package.
    if ([...http].some((alias) => local.has(alias))) receivers.clear();
    for (let k = j + 1; k < end[j]; k++) {
      if (t[k] === "func") {
        unit.skipped++;
        break;
      }
      if (
        !id(t[k]) ||
        t[k + 1] !== "(" ||
        /^(if|for|switch|return|select|case|range|go|defer|map|chan|type|make|len|cap|append|copy|delete|close|panic|recover|new|print|println|string|int|byte|error)$/.test(
          t[k],
        )
      )
        continue;
      const receiver = t[k - 1] === "." ? t[k - 2] : null;
      if (
        receiver &&
        receivers.has(receiver) &&
        t[k] === "HandleFunc" &&
        t[k - 3] !== "."
      ) {
        const match = str(t[k + 2])?.match(
          /^(GET|PUT|PATCH|DELETE|POST|HEAD|OPTIONS) (\/\S*)$/,
        );
        if (
          match &&
          t[k + 3] === "," &&
          id(t[k + 4]) &&
          !local.has(t[k + 4]) &&
          t[k + 5] === ")"
        )
          unit.routes.push({
            verb: match[1],
            path: match[2],
            line: lines[k],
            name: t[k + 4],
            owner: "",
            arity: 2,
          });
        else unit.skipped++;
        continue;
      }
      const known =
        receiver === null
          ? !local.has(t[k])
          : receiver === self && t[k - 3] !== "." && !local.has(self);
      method.calls.push({
        owner: receiver ? owner : "",
        name: t[k],
        line: lines[k],
        arity: arity(k + 1),
        unknown: !known,
      });
    }
    i = end[j];
  }
  return unit;
}
parentPort.postMessage(
  workerData.files.map((file) => {
    try {
      return parse(file);
    } catch {
      return null;
    }
  }),
);
