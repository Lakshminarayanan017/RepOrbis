import { DatabaseSync } from "node:sqlite";
import { createStore } from "../packages/core/store.ts";
const sql = new DatabaseSync(process.argv[2]);
const db = createStore(sql);
const lease = db.claim("demo", "baseline", "interrupt", 120000, true)!;
sql.function("stop_before_commit", () => {
  process.exit(77);
});
sql.exec(
  "CREATE TEMP TRIGGER stop_writer AFTER UPDATE ON active_view BEGIN SELECT stop_before_commit(); END",
);
db.publish(
  "demo",
  "baseline",
  db.read("demo", "baseline", lease.expected),
  lease.expected,
  lease,
);
throw Error("Expected interruption");
