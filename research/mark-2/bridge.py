"""Reference experiment for bounded impact and provenance. Synthetic facts only."""

from collections import defaultdict, deque
from dataclasses import dataclass, replace
from random import Random
import json


@dataclass(frozen=True)
class Link:
    source: str
    target: str
    evidence: str
    kind: str
    env: str = "prod"
    source_rev: int = 1
    target_rev: int = 1
    confirmed: bool = True


def trace(
    links, versions, grants, start, depth, env="prod", reverse=False, budget=10000
):
    # The experiment represents one active version and one service per repository.
    if grants is None or start not in grants or start not in versions:
        return {"status": "unavailable"}
    graph = defaultdict(list)
    for link in links:
        if link.source not in grants or link.target not in grants:
            continue
        if link.env != env or (
            versions.get(link.source),
            versions.get(link.target),
        ) != (link.source_rev, link.target_rev):
            continue
        a, b = (link.target, link.source) if reverse else (link.source, link.target)
        graph[a].append((b, link.evidence, link.confirmed))
    distance = {start: 0}
    pending = deque([start])
    parents = defaultdict(list)
    candidates = set()
    limited = set()
    work = 0
    while pending:
        node = pending.popleft()
        for target, evidence, confirmed in sorted(graph[node]):
            if work >= budget:
                limited.add("budget")
                pending.clear()
                break
            work += 1
            if not confirmed:
                candidates.add(evidence)
                continue
            if distance[node] == depth:
                if target not in distance:
                    limited.add("depth")
                continue
            if target not in distance:
                distance[target] = distance[node] + 1
                pending.append(target)
            if distance[target] == distance[node] + 1:
                parents[target].append(evidence)
    return {
        "status": "visible scope",
        "distance": distance,
        "parents": dict(parents),
        "candidates": sorted(candidates),
        "limits": sorted(limited),
        "requestedDepth": depth,
        "reachedDepth": max(distance.values()),
    }


def release(builds, declared, observed, trusted_builders):
    # Signature verification belongs to an external verifier. Input models its verdict.
    if not declared or not observed:
        return "insufficient evidence"
    if declared != observed:
        return "drift"
    if not observed.startswith("sha256:") or len(observed) != 71:
        return "insufficient evidence"
    matches = {
        b["commit"]
        for b in builds
        if b["digest"] == observed
        and b["verified"]
        and b["builder"] in trusted_builders
        and b["commit"]
    }
    if len(matches) > 1:
        return "conflict"
    return next(iter(matches), "insufficient evidence")


def scenario_tests():
    links = [
        Link("web", "orders", "route", "HTTP"),
        Link("orders", "ledger", "topic", "event"),
        Link("ledger", "reports", "dataset", "data"),
        Link("reports", "orders", "retry", "event"),
        Link("orders", "legacy", "same-path", "HTTP", confirmed=False),
        Link("web", "legacy", "staging", "HTTP", env="stage"),
        Link("orders", "old", "expired", "RPC", target_rev=0),
    ]
    versions = {name: 1 for edge in links for name in (edge.source, edge.target)}
    grants = set(versions)

    def run(data=links, access=grants, start="web", depth=5, **kwargs):
        return trace(data, versions, access, start, depth, **kwargs)

    full = run()
    assert full["distance"] == {"web": 0, "orders": 1, "ledger": 2, "reports": 3}
    assert full["candidates"] == ["same-path"]
    assert run(depth=1)["limits"] == ["depth"]
    assert run(budget=1)["limits"] == ["budget"]
    assert run(start="reports", reverse=True)["distance"]["web"] == 3
    assert run(env="stage")["distance"] == {"web": 0, "legacy": 1}
    assert run(access=None) == {"status": "unavailable"}
    assert run(access=grants - {"web"}) == {"status": "unavailable"}
    hidden = grants - {"ledger"}
    assert run(access=hidden) == run(
        [e for e in links if "ledger" not in (e.source, e.target)], hidden
    )
    assert "reports" not in run(access=hidden)["distance"]
    assert run(list(reversed(links))) == full
    assert set(
        run(links + [replace(links[0], evidence="route2")])["parents"]["orders"]
    ) == {"route", "route2"}
    old = "sha256:" + "a" * 64
    new = "sha256:" + "b" * 64
    build = dict(commit="rev1", builder="ci", verified=True, digest=old)
    cases = [
        ([build], old, old, "rev1"),
        ([build], old, new, "drift"),
        ([build], "latest", "latest", "insufficient evidence"),
        ([dict(build, verified=False)], old, old, "insufficient evidence"),
        ([dict(build, builder="unknown")], old, old, "insufficient evidence"),
        ([build, dict(build, commit="rev2")], old, old, "conflict"),
        ([build, dict(build, digest=new)], new, new, "rev1"),
        ([build], old, None, "insufficient evidence"),
        ([], old, old, "insufficient evidence"),
    ]
    for records, declared, observed, expected in cases:
        assert release(records, declared, observed, {"ci"}) == expected
    return {
        "trace": full,
        "restricted": run(access=hidden),
        "release_cases": len(cases),
    }


def oracle_checks():
    # Independent fixed-point comparison of minimum distances on random cyclic graphs.
    rng = Random(42)
    checks = 0
    for _ in range(100):
        nodes = list(map(str, range(35)))
        edges = [
            Link(
                rng.choice(nodes),
                rng.choice(nodes),
                str(i),
                "HTTP",
                confirmed=rng.random() > 0.15,
            )
            for i in range(160)
        ]
        grants = {"0"} | {n for n in nodes if rng.random() > 0.2}
        for reverse in (False, True):
            for depth in (0, 1, 3, 8):
                expected = {"0": 0}
                for step in range(1, depth + 1):
                    before = set(expected)
                    for e in edges:
                        a, b = (e.target, e.source) if reverse else (e.source, e.target)
                        if e.confirmed and a in before and b in grants:
                            expected.setdefault(b, step)
                actual = trace(
                    edges, dict.fromkeys(nodes, 1), grants, "0", depth, reverse=reverse
                )
                assert actual["distance"] == expected
                checks += 1
    return checks


if __name__ == "__main__":
    print(
        json.dumps(
            {"examples": scenario_tests(), "oracle_checks": oracle_checks()}, indent=2
        )
    )
