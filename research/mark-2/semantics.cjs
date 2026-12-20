// Run in a disposable fixture, with dependencies available on NODE_PATH or locally.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, execFileSync } = require("node:child_process");
const { pathToFileURL, fileURLToPath } = require("node:url");
const rpc = require("vscode-jsonrpc/node");
const { fromBinary } = require("@bufbuild/protobuf");
const scipModule = require.resolve
  .paths("@scip-code/scip")
  .map((base) => path.join(base, "@scip-code/scip/dist/scip_pb.js"))
  .find(fs.existsSync);
const { IndexSchema } = require(scipModule);
const dir = fs.mkdtempSync(
  path.join(process.env.RO_SCRATCH || os.tmpdir(), "ro-sem-"),
);
if (process.env.RO_DEBUG) console.error(dir);
const files = {
  "auth.ts": "export class Account { validate() { return true; } }",
  "billing.ts": "export class Account { validate() { return false; } }",
  "barrel.ts": "export {Account as Identity} from './auth';",
  "main.ts": [
    "import {Identity as Auth} from './barrel';",
    "import {Account as Bill} from './billing';",
    "new Auth().validate();",
    "new Bill().validate();",
    "class Special extends Auth {}",
    "new Special().validate();",
    "function check(x: Auth | Bill) { return x.validate(); }",
    "function loose(x: any) { return x.validate(); }",
    "function shadow(Auth: Bill) { return Auth.validate(); }",
    "const emoji = '🟣'; new Auth().validate();",
    "new Auth().missing();",
  ].join("\n"),
};
const cases = [
  "barrel alias",
  "same name",
  "inherited",
  "union",
  "any",
  "shadow",
  "unicode",
  "missing",
];
const lines = [2, 3, 5, 6, 7, 8, 9, 10];
const source = files["main.ts"].split("\n");
const positions = lines.map((line) => ({
  line,
  character: source[line].lastIndexOf(".") + 1,
}));
const uri = pathToFileURL(path.join(dir, "main.ts")).href;
const rootUri = pathToFileURL(dir).href;
const tsServer = require.resolve("typescript/lib/tsserver.js");
function initializeFiles() {
  for (const [name, value] of Object.entries(files))
    fs.writeFileSync(path.join(dir, name), value);
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({ name: "fixture", version: "1.0.0" }),
  );
  fs.writeFileSync(
    path.join(dir, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        target: "ES2020",
        module: "commonjs",
        skipLibCheck: true,
      },
      include: ["*.ts"],
    }),
  );
}
function index() {
  const start = performance.now();
  execFileSync(
    process.execPath,
    [
      require.resolve("@sourcegraph/scip-typescript"),
      "index",
      "--no-progress-bar",
    ],
    { cwd: dir, timeout: 90000 },
  );
  const data = fromBinary(
    IndexSchema,
    fs.readFileSync(path.join(dir, "index.scip")),
  );
  const doc = data.documents.find((d) => d.relativePath === "main.ts");
  const defs = new Map();
  for (const d of data.documents)
    for (const o of d.occurrences) {
      if (o.symbolRoles & 1) defs.set(o.symbol, d.relativePath);
    }
  return {
    ms: Math.round(performance.now() - start),
    documents: data.documents.length,
    encoding: doc.positionEncoding,
    bindings: positions.map(({ line, character }) =>
      doc.occurrences
        .filter((o) => o.range[0] === line && o.range[1] === character)
        .map((o) => defs.get(o.symbol) || o.symbol),
    ),
  };
}
async function main() {
  initializeFiles();
  const scip = index();
  const start = performance.now();
  const child = spawn(
    process.execPath,
    [require.resolve("typescript-language-server/lib/cli.mjs"), "--stdio"],
    { cwd: dir, stdio: ["pipe", "pipe", "inherit"] },
  );
  const connection = rpc.createMessageConnection(
    new rpc.StreamMessageReader(child.stdout),
    new rpc.StreamMessageWriter(child.stdin),
  );
  const timer = setTimeout(() => {
    child.kill();
    process.exitCode = 1;
  }, 90000);
  connection.onRequest("workspace/configuration", (p) =>
    p.items.map(() => ({})),
  );
  if (process.env.RO_DEBUG)
    connection.onNotification("window/logMessage", (p) =>
      console.error(p.message),
    );
  connection.listen();
  try {
    const initialized = await connection.sendRequest("initialize", {
      processId: process.pid,
      rootUri,
      capabilities: { textDocument: { definition: { linkSupport: true } } },
      initializationOptions: { tsserver: { path: tsServer } },
    });
    await connection.sendNotification("initialized", {});
    for (const [name, text] of Object.entries(files)) {
      if (process.env.RO_ENTRY_ONLY && name !== "main.ts") continue;
      const fileUri = pathToFileURL(path.join(dir, name)).href;
      await connection.sendNotification("textDocument/didOpen", {
        textDocument: {
          uri: fileUri,
          languageId: "typescript",
          version: 1,
          text,
        },
      });
    }
    if (process.env.RO_DEBUG)
      console.error(
        JSON.stringify(
          await connection.sendRequest("textDocument/hover", {
            textDocument: { uri },
            position: positions[0],
          }),
        ),
      );
    const findings = [];
    for (const [i, position] of positions.entries()) {
      const before = performance.now();
      const response = await connection.sendRequest("textDocument/definition", {
        textDocument: { uri },
        position,
      });
      const destinations = []
        .concat(response || [])
        .map((x) => path.basename(fileURLToPath(x.uri || x.targetUri)));
      findings.push({
        case: cases[i],
        scip: scip.bindings[i],
        lsp: destinations,
        ms: +(performance.now() - before).toFixed(2),
      });
    }
    const refs = await connection.sendRequest("textDocument/references", {
      textDocument: { uri },
      position: positions[0],
      context: { includeDeclaration: false },
    });
    const refLines = refs
      .filter(
        (x) =>
          fileURLToPath(x.uri).toLowerCase() ===
          fileURLToPath(uri).toLowerCase(),
      )
      .map((x) => x.range.start.line + 1);
    const next = files["main.ts"].replace("new Auth()", "new Bill()");
    await connection.sendNotification("textDocument/didChange", {
      textDocument: { uri, version: 2 },
      contentChanges: [{ text: next }],
    });
    const changed = await connection.sendRequest("textDocument/definition", {
      textDocument: { uri },
      position: positions[0],
    });
    console.log(
      JSON.stringify(
        {
          entryOnly: Boolean(process.env.RO_ENTRY_ONLY),
          node: process.version,
          scipMs: scip.ms,
          docs: scip.documents,
          scipEncoding: scip.encoding,
          lspEncoding: initialized.capabilities.positionEncoding || "utf-16",
          lspTotalMs: Math.round(performance.now() - start),
          findings,
          refLines,
          edited: []
            .concat(changed || [])
            .map((x) => path.basename(fileURLToPath(x.uri || x.targetUri))),
        },
        null,
        2,
      ),
    );
    await connection.sendRequest("shutdown");
    await connection.sendNotification("exit");
  } finally {
    clearTimeout(timer);
    connection.dispose();
    child.kill();
  }
}
main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
