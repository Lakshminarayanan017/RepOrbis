// Compare identical reverse dependency queries through the two Node drivers.
const { DatabaseSync } = require("node:sqlite");
const graph = require("@ladybugdb/core");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "ro-storage-"));
const skew = process.env.RO_SKEW === "1";
const percentile = (values, p) =>
  +values
    .slice()
    .sort((a, b) => a - b)
    [Math.ceil(values.length * p) - 1].toFixed(3);
const now = () => performance.now();
async function trial(size) {
  const nodes = ["id"];
  if (process.env.RO_PROGRESS) console.error("Loading", size);
  const edges = ["src,dst"];
  const reverse = Array.from({ length: size }, () => []);
  for (let i = 0; i < size; i++) {
    nodes.push(String(i));
    const targets = new Set([
      (i + 1) % size,
      (i * 31 + 17) % size,
      Math.floor(i / 100) * 100,
    ]);
    if (skew && i % 50 === 0) targets.add(9);
    for (const dst of targets) {
      edges.push(i + "," + dst);
      reverse[dst].push(i);
    }
  }
  const file = (name) =>
    path.join(folder, size + "-" + name).replaceAll("\\", "/");
  fs.writeFileSync(file("nodes.csv"), nodes.join("\n"));
  fs.writeFileSync(file("edges.csv"), edges.join("\n"));
  const sql = new DatabaseSync(file("sql.db"));
  const db = new graph.Database(file("graph.db"), 256 * 1024 * 1024);
  const conn = new graph.Connection(db, 2);
  async function cypher(query) {
    const result = await conn.query(query);
    try {
      return await result.getAll();
    } finally {
      result.close();
    }
  }
  try {
    sql.exec("CREATE TABLE edges(src INTEGER,dst INTEGER); BEGIN");
    const insert = sql.prepare("INSERT INTO edges VALUES (?,?)");
    for (const [dst, sources] of reverse.entries())
      for (const src of sources) insert.run(src, dst);
    sql.exec(
      "COMMIT; CREATE INDEX rev ON edges(dst,src); CREATE INDEX fwd ON edges(src,dst)",
    );
    await cypher("CREATE NODE TABLE Item(id INT64, PRIMARY KEY(id))");
    await cypher("CREATE REL TABLE Uses(FROM Item TO Item)");
    await cypher("COPY Item FROM '" + file("nodes.csv") + "' (HEADER=true)");
    await cypher("COPY Uses FROM '" + file("edges.csv") + "' (HEADER=true)");
    const workload = [];
    for (const [kind, target, depth] of [
      ["leaf", 37, 1],
      ["hub", 0, 1],
      ["two", 0, 2],
      ["three", 0, 3],
      ["wide", 9, 1],
    ]) {
      if (!skew && kind === "wide") continue;
      if (process.env.RO_PROGRESS) console.error("Query", size, kind);
      let expected = [target];
      for (let step = 0; step < depth; step++)
        expected = [...new Set(expected.flatMap((i) => reverse[i]))];
      expected.sort((a, b) => a - b);
      const joins = Array.from(
        { length: depth - 1 },
        (_, i) =>
          " JOIN edges e" + (i + 1) + " ON e" + i + ".src=e" + (i + 1) + ".dst",
      ).join("");
      const query =
        "SELECT DISTINCT e" +
        (depth - 1) +
        ".src AS id FROM edges e0" +
        joins +
        " WHERE e0.dst=" +
        target;
      const pattern =
        "(a:Item)" +
        Array.from(
          { length: depth },
          (_, i) => "-[:Uses]->(b" + i + ":Item)",
        ).join("");
      const statement =
        "MATCH " +
        pattern +
        " WHERE b" +
        (depth - 1) +
        ".id=" +
        target +
        " RETURN DISTINCT a.id AS id";
      if (expected.length > 5000) {
        workload.push({
          kind,
          target,
          depth,
          count: expected.length,
          status: "oracle only, above lab cap",
        });
        continue;
      }
      const series = { sqlite: [], ladybug: [] };
      for (let run = 0; run < 23; run++) {
        const order = run % 2 ? ["sqlite", "ladybug"] : ["ladybug", "sqlite"];
        for (const engine of order) {
          const start = now();
          const rows =
            engine === "sqlite"
              ? sql.prepare(query).all()
              : await cypher(statement);
          const elapsed = now() - start;
          assert.deepEqual(
            rows.map((r) => Number(r.id)).sort((a, b) => a - b),
            expected,
          );
          if (run >= 3) series[engine].push(elapsed);
        }
      }
      workload.push({
        kind,
        target,
        depth,
        count: expected.length,
        checksum: createHash("sha256")
          .update(JSON.stringify(expected))
          .digest("hex")
          .slice(0, 12),
        ms: Object.fromEntries(
          Object.entries(series).map(([k, v]) => [
            k,
            { median: percentile(v, 0.5), p95: percentile(v, 0.95) },
          ]),
        ),
      });
    }
    return { nodes: size, edges: edges.length, workload };
  } finally {
    sql.close();
    await conn.close();
    await db.close();
  }
}
async function main() {
  const results = [];
  const sizes = process.argv.slice(2).map(Number);
  for (const size of sizes.length ? sizes : [10000, 100000, 300000])
    results.push(await trial(size));
  console.log(
    JSON.stringify(
      {
        node: process.version,
        sqlite: process.versions.sqlite,
        skew,
        iterations: 20,
        results,
      },
      null,
      2,
    ),
  );
}
main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
