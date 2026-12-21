import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { CodeFacts } from "./discovery.ts";

type Source = { path: string; text: string };
import { appendGraph, type LanguageFacts } from "./language-facts.ts";
const worker = fileURLToPath(
  new URL("../worker/python_graph.py", import.meta.url),
);

export function pythonGraph(
  files: Source[],
  paths: string[],
  outline = false,
  nodeLimit = 10000,
  edgeLimit = 22000,
) {
  return new Promise<LanguageFacts>((resolve, reject) => {
    const child = execFile(
      process.env.REPORBIS_PYTHON ||
        (process.platform === "win32" ? "python" : "python3"),
      ["-I", "-S", "-B", "-X", "utf8", worker],
      {
        windowsHide: true,
        timeout: 15000,
        maxBuffer: 8 * 1024 * 1024,
        encoding: "utf8",
      },
      (error, stdout) => {
        if (error) return reject(Error("Python parser unavailable"));
        try {
          resolve(JSON.parse(stdout));
        } catch {
          reject(Error("Python parser stopped"));
        }
      },
    );
    child.stdin?.on("error", () => reject(Error("Python parser stopped")));
    child.stdin?.end(
      JSON.stringify({
        files,
        paths: paths.filter((p) => /\.py$/i.test(p)),
        outline,
        nodeLimit,
        edgeLimit,
      }),
    );
  });
}
export async function mergePython(
  facts: CodeFacts,
  files: Source[],
  paths: string[],
) {
  if (!files.length) return;
  const offset = facts.nodes.length;
  const py = await pythonGraph(
    files,
    paths,
    false,
    10000 - offset,
    22000 - facts.edges.length,
  );
  appendGraph(facts, py);
}
