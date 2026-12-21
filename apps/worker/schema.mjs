// Read a conservative line-oriented subset. Ignore datasource, generator,
// defaults and arbitrary attribute values. Never retain schema text.
export function schemaFacts(files) {
  const models = [];
  let gaps = 0,
    fields = 0;
  for (const { path, text } of files) {
    let current,
      block = false;
    const seen = new Set();
    for (const [i, raw] of text.split(/\r?\n/).entries()) {
      const line = raw.replace(/\/\/.*$/, "").trim();
      if (!line) continue;
      if (line.includes("/*") || line.includes("*/")) {
        block = true;
        break;
      }
      if (!current) {
        if (!/^model\b/.test(line)) continue;
        const match = /^model\s+([A-Za-z]\w{0,99})\s*\{$/.exec(line);
        if (!match || seen.has(match[1])) {
          block = true;
          break;
        }
        seen.add(match[1]);
        current = {
          file: path,
          line: i + 1,
          name: match[1],
          table: "",
          fields: [],
        };
        continue;
      }
      if (line === "}") {
        if (!current.fields.length || models.length >= 500) {
          block = true;
          break;
        }
        models.push(current);
        current = undefined;
        continue;
      }
      if (line.startsWith("@@")) {
        if (line.startsWith("@@map")) {
          const m = /^@@map\(\s*"([A-Za-z_]\w{0,99})"\s*\)$/.exec(line);
          if (!m || current.table) {
            block = true;
            break;
          }
          current.table = m[1];
        } else if (line.startsWith("@@ignore")) {
          block = true;
          break;
        }
        continue;
      }
      const f =
        /^([A-Za-z]\w{0,99})\s+([A-Za-z]\w{0,99})(\[\]|\?)?(?:\s+(@.*))?$/.exec(
          line,
        );
      if (
        !f ||
        ++fields > 5000 ||
        current.fields.some((x) => x.name === f[1])
      ) {
        block = true;
        break;
      }
      const attributes = (f[4] ?? "").replace(/"(?:[^"\\]|\\.)*"/g, '""');
      if (/@ignore\b/.test(attributes)) continue;
      current.fields.push({
        name: f[1],
        type: f[2],
        arity: f[3] ?? "",
        line: i + 1,
        id: /@id\b/.test(attributes),
        relation: /@relation\b/.test(attributes),
      });
    }
    if (block || current) {
      gaps++;
      while (models.at(-1)?.file === path) models.pop();
    }
  }
  return { models, gaps };
}
