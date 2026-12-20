"""File retrieval on the pinned Zod fixture. Query labels were chosen before the run."""

import json
import re
import sqlite3
import subprocess
import sys
from pathlib import Path

root = Path(sys.argv[1])
revision = subprocess.check_output(
    ["git", "-C", str(root), "rev-parse", "HEAD"], text=True
).strip()
assert revision == "e3309646b9165cffa3e0af305d9c01f6167bc2da"
base = root / "packages/zod/src/v4"
labels = {
    "$ZodCheck": "checks",
    "$ZodAsyncError": "core",
    "$ZodError": "errors",
    "treeifyError": "errors",
    "prettifyError": "errors",
    "JSONSchemaGenerator": "json-schema-generator",
    "toJSONSchema": "json-schema-processors",
    "$ZodCyclicError": "memoizer",
    "safeParse": "parse",
    "email": "regexes",
    "$ZodRegistry": "registries",
    "$ZodType": "schemas",
    "$ZodPipe": "schemas",
    "joinValues": "util",
    "version": "versions",
}
con = sqlite3.connect(":memory:")
con.execute("CREATE VIRTUAL TABLE src USING fts5(path UNINDEXED,body)")
declarations = {}
for file in sorted(base.rglob("*.ts")):
    name = file.relative_to(base).as_posix()
    text = file.read_text(encoding="utf8")
    con.execute("INSERT INTO src VALUES (?,?)", (name, text))
    for symbol in set(
        re.findall(r"^export (?:const|function|class|interface) ([\w$]+)", text, re.M)
    ):
        declarations.setdefault(symbol, []).append(name)


def rank(items, expected):
    return items.index(expected) + 1 if expected in items else None


def score(values):
    return dict(
        top1=values.count(1),
        top5=sum(1 for x in values if x and x <= 5),
        mrr=round(sum(1 / x for x in values if x) / len(values), 3),
    )


rows = []
for symbol, stem in labels.items():
    expected = "core/" + stem + ".ts"
    baseline = [
        r[0]
        for r in con.execute(
            "SELECT path FROM src WHERE src MATCH ? ORDER BY bm25(src),path",
            ('"' + symbol + '"',),
        )
    ]
    scoped = [p for p in baseline if p.startswith("core/")]
    direct = [p for p in declarations.get(symbol, []) if p.startswith("core/")]
    rows.append(
        [
            symbol,
            expected,
            rank(baseline, expected),
            rank(scoped, expected),
            rank(direct, expected),
        ]
    )
print(
    json.dumps(
        dict(
            sha=revision,
            sqlite=sqlite3.sqlite_version,
            files=con.execute("SELECT count(*) FROM src").fetchone()[0],
            scores={
                name: score([row[i] for row in rows])
                for i, name in enumerate(["fts", "scoped", "declaration"], 2)
            },
            rows=rows,
        ),
        indent=2,
    )
)
