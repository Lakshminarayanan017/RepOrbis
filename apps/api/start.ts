import { demo } from "./main.ts";
import { createStore } from "../../packages/core/store.ts";
import { ready, refresh } from "../worker/scheduler.ts";
import { homedir } from "node:os";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
const port = Number(process.env.PORT ?? 4317);
const dir = resolve(
  process.env.REPORBIS_DATA_DIR ??
    join(process.env.LOCALAPPDATA ?? homedir(), ".reporbis"),
);
mkdirSync(dir, { recursive: true, mode: 0o700 });
const file = join(dir, "synthetic-v1.sqlite");
const store = createStore(file);
const controller = new AbortController();
const app = demo(port, store, join(dir, "public-graphs-v1.sqlite"));
for (const event of ["SIGINT", "SIGTERM"] as const)
  process.once(event, () => {
    controller.abort();
    void app.close();
  });
const warm = ready(store);
const work = refresh(
  file,
  controller.signal,
  process.argv.includes("--refresh"),
);
if (!warm) await work;
else
  void work.catch((error) => {
    if (!controller.signal.aborted)
      console.error("Refresh failed. Keeping last published views.", error);
  });
console.log(
  "RepOrbis synthetic workspace",
  await app.listen({ host: "127.0.0.1", port }),
);
