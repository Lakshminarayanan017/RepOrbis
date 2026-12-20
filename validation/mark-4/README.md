# MARK_4 | Verification and handoff

[First build](../../docs/mark-4/first-build.md) · [Backlog](../../docs/mark-4/backlog.csv) · [Scenario register](../RepOrbis-scenarios.csv)

## Reproduce the planning checks

Use Python 3.10+ and Git from the project root. The checker creates disposable repositories outside the project. To retain a fixture set for engineering use, run the second command in PowerShell with a fresh destination.

```powershell
python -B validation/mark-4/check_plan.py
python -B validation/mark-4/prepare_fixtures.py (Join-Path $env:TEMP ("reporbis-" + [guid]::NewGuid()))
```

[Checker](check_plan.py) · [Input generator](prepare_fixtures.py)

## Recorded run RO-M4-20261220-01

Windows, Python 3.10, Git 2.38.0.windows.1. The checker exited successfully. All 40 tasks were dependency ordered. All 130 register IDs were referenced and the 15 privacy IDs were mapped to F03. First-build effort was 49–83 person-days and all planned phases totaled 142–260. Two independent builds produced identical manifests. The baseline excerpts matched the MARK_3 example byte for byte. Both providers shared the same operation and route. The edited web commit retained only the untyped field read. The 12 [MARK_3 contract and storage checks](../mark-3/README.md) also passed.

| Input | Git commit |
|---|---|
| payments | ebb58865578107d53948eb516b308d6d768d5501 |
| decoy | 1eb03d2c38cc14e607138c575dfacf3bdd01e72e |
| web baseline | 063ff3bf7ff66661affc34bedb9ed8364232df3b |
| web edited | 5fb8a201f076d8cd5a3c38553cb3080ee6f2ac4a |

These checks establish input reproducibility and task mapping. Product behavior below remains untested.

## Proposed C07 acceptance run

Start from a fresh database. Feed only Git inputs, profile and synthetic policy to the indexer. Keep the [oracle](../mark-3/example.json) in the test harness. Resolve opaque IDs by authorized occurrence and compare repository, actual pin, path, lines, excerpt, relation, basis and path order. Compare placeholder revisions via the manifest. Ignore only run-specific handles. Exercise the browser with networking limited to local services.

| Test | Action | Required result |
|---|---|---|
| 01 | Index baseline.json with the edited web HEAD | One checkout → pay → amount_cents path, one crossing, one unresolved legacy site, partial coverage, unknown exposure and zero approvals |
| 02 | Select decoy's identically named field | Zero confirmed checkout paths to decoy |
| 03 | Index unbound.json | Zero confirmed cross-repository reads and explicit uncertainty |
| 04 | Index edited.json, then rebuild from scratch | Zero confirmed checkout paths, legacy still unresolved and zero canonical fact differences between the two edited builds |
| 05 | Reopen the authorized baseline evidence | Web lines 1–5 and payments line 1 match the original commits exactly |
| 06 | Add a second tenant with colliding IDs and compare a hidden consumer with an absent one | Zero cross-tenant reads and identical normalized visible body, counts, ordering and continuations |
| 07 | Revoke access between lookup and delivery, then simulate throttled permission checks | Zero stale excerpts or cached findings. Unknown entitlement yields 503 temporarily_unavailable. A stale cursor cannot resume |
| 08 | Kill a writer, retry a completed job and resume an expired lease | Only an intact generation is visible, with zero duplicate claims or stale publications |
| 09 | Seed two visible consumers, a cycle, a hidden shortcut and a separate visible path. Use page size one | Exactly two unique consumers across pages, same as a full walk. Keep the visible path. Changed request or expired cursor requires restart |
| 10 | Disconnect model access, disable WebGL and use keyboard only | Complete the same investigation and open both citations. No model calls, hardcoded responses or hidden graph data |

Require 10/10 with every prerequisite task acceptance check recorded. A skipped case leaves C07 open. Save a separate run ID with application revision, environment, profile and policy versions, actor, manifest pins, generation, observed values, evidence locations and reviewer. Keep private evidence out of the project. The [pilot protocol](../mark-2/MARK_2-pilot-protocol.md) governs separate customer admission and measurement decisions.
