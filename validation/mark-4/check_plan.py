"""Check planning integrity and synthetic inputs only. Run with Python 3.10+."""

import csv
import json
from pathlib import Path
import tempfile
from prepare_fixtures import git, prepare

ROOT = Path(__file__).resolve().parents[2]


def records(path):
    with (ROOT / path).open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def check_plan():
    cases = records("validation/RepOrbis-scenarios.csv")
    expected = {f"RO-{i:03}" for i in range(1, 131)}
    assert len(cases) == 130 and {r["ID"] for r in cases} == expected
    tasks = records("docs/mark-4/backlog.csv")
    totals, finish, upstream, refs = {}, {}, {}, {}
    for row in tasks:
        key = row["ID"]
        assert key not in finish and all(
            row[k].strip() for k in ("Owner", "Module", "Task", "Acceptance")
        ), key
        deps = row["Requires"].split(",") if row["Requires"] else []
        assert all(d in finish for d in deps), (key, deps)
        upstream[key] = set(deps).union(*(upstream[d] for d in deps))
        refs[key] = set(row["Scenarios"].split())
        days = int(row["Low"]), int(row["High"])
        assert 0 < days[0] <= days[1]
        finish[key] = [
            n + max((finish[d][i] for d in deps), default=0) for i, n in enumerate(days)
        ]
        total = totals.setdefault(key[0], [0, 0])
        for i in range(2):
            total[i] += days[i]
    assert len(tasks) == 40 and set.union(*refs.values()) == expected
    assert upstream["H03"] == set(finish) - {"H03"}
    assert upstream["C07"] == {k for k in finish if k[0] in "ABC"} - {"C07"}
    assert {"D06", "E04"} <= upstream["F03"]
    assert {f"RO-{i}" for i in range(103, 118)} <= refs["F03"]
    assert all("F03" in upstream[k] for k in ("F04", "G02", "G03", "H02"))
    plan = (ROOT / "docs/mark-4/implementation-plan.md").read_text("utf8")
    for phase, (low, high) in totals.items():
        assert f"| {phase} | {low}-{high} |" in plan
    for phases, end in [("ABC", "C07"), ("ABCDEFGH", "H03")]:
        effort = [sum(totals[p][i] for p in phases) for i in range(2)]
        print(end, "person-days", effort, "dependency days", finish[end])
    print(
        "40 ordered tasks, 130 scenario references covered, privacy prerequisites linked"
    )


def check_inputs(root):
    prepare(root)
    states = {p.stem: json.loads(p.read_bytes()) for p in root.glob("*.json")}
    base = states["baseline"]
    pins = base["pins"]
    assert states["unbound"] == {"pins": pins}
    assert base["binding"]["revision"] == pins["payments"]
    edited = states["edited"]["pins"]["web"]
    assert states["edited"] == dict(base, pins=dict(pins, web=edited))
    assert git(root / "web", "rev-parse", "HEAD^").decode().strip() == pins["web"]
    oracle = json.loads((ROOT / "validation/mark-3/example.json").read_bytes())
    for e in oracle["evidence"]:
        repo = e["repository"]
        data = git(root / repo, "show", pins[repo] + ":" + e["path"])
        assert data == e["excerpt"].encode()
    changed = git(root / "web", "show", edited + ":src/checkout.ts")
    assert (
        changed.count(b"p.amount_cents") == 1
        and b"legacy(p: any) { return p.amount_cents;" in changed
    )
    routes = []
    for name in ("payments", "decoy"):
        route = json.loads(git(root / name, "show", pins[name] + ":route.json"))
        assert route.pop("service") == name
        routes.append(route)
    assert routes[0] == routes[1] and pins["payments"] != pins["decoy"]
    return states


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Run without Python optimization")
    check_plan()
    with tempfile.TemporaryDirectory() as temp:
        first = check_inputs(Path(temp) / "first")
        second = check_inputs(Path(temp) / "second")
        assert first == second
        print(
            "Two identical sets of pins, matching excerpts, route collision and edited control"
        )
        print(first["baseline"]["pins"], first["edited"]["pins"]["web"])
