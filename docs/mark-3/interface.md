# MARK_3 | Investigation interface

[System architecture](architecture.md) · [Saved design direction](../overview/project_view.md) · [Example payload](../../validation/mark-3/example.json)

## The first screen

A service owner opens **Impact**, selects a workspace and environment, and finds a symbol by name. Matches show the repository, qualified owner and source location whenever permitted. Duplicate names require explicit selection. Keep the selected revision visible when navigating between the graph, table and source evidence. A branch refresh offers a new investigation. Preserve the previous result until the user chooses it or authorization expires.

The fixture should read as follows when rendered.

| Area | Example content or behavior |
|---|---|
| Context bar | Shop / prod / generation g1 / 3 requested crossings |
| Target | Payment.amount_cents with its pinned payments source |
| Decision | **Review needed**. Checkout reads this field. Deployment exposure is unknown. |
| Coverage | Partial · 1 crossing reached · ambiguous reference in checkout.ts |
| Graph | Checkout calls pay. The client reads the contract field. The untyped legacy access appears separately as a candidate. |
| Evidence | Open checkout.ts lines 1–5 and payment.ts line 1 side by side. Highlight the typed read and the untyped access separately. |
| Scope note | Assessment covers your authorized scope. Organization-wide approval requires the release owner. |

Labels in the synthetic fixture come from the selected symbol and evidence. Before general UI release add a batch resolver for permitted node labels and ownership, or include a scoped label map with the response. A client must never infer a hidden label from handle structure.

## Screen layout and navigation

- **Desktop** — Workspace navigation, investigation center and inspector. Keep target, environment, coverage and unresolved issues above the graph. Default to a compact path and a sortable findings table. Put the source inspector beside the selected finding.
- **Small screens** — Use a single column with Findings, Path and Evidence tabs. Keep the selected symbol and incomplete status visible. Back navigation restores the previous selection and scroll position after permission checks.
- **Graph** — Show the selected path first. Collapse larger neighborhoods by repository or service. Load permitted neighbors on expansion. Pan, zoom, fit selection and return to target should be keyboard accessible. Mirror selection in the table. A collapsed group represents loaded records only.
- **Source** — Show repository, commit, file, line range, producer and claim basis when available. Separate exact code, configuration, runtime evidence and generated explanation. Preserve the source link through the pinned evidence endpoint.
- **Later surfaces** — Inventory, project delivery, owners, governance and administration reuse the context bar, authorization rules and evidence inspector. Keep their navigation hidden until a working capability is enabled.

## Visual language

Use the saved Black Panther film-title reference for the RepOrbis wordmark and principal headings. Define a licensed display face or independently drawn lettering before shipment. The exact font is open. Pair it with a legible sans-serif for controls and a monospace face for code. Reserve metallic facets and violet highlights for the wordmark, selection and important paths. Keep large text areas quiet.

| Proposed token | Value | Usage |
|---|---|---|
| Canvas | #09070F | Graph and app background |
| Panel | #171222 | Inspector, dialogs and navigation |
| Raised | #261B39 | Active surfaces |
| Primary text | #F4F1FB | Body, source and titles |
| Secondary text | #C2B9D4 | Context and metadata |
| Focus | #C6A5FF | Keyboard focus and selected path |
| Contract | #A994FF | Contract edges and operation indicators |
| Observed | #71E1CF | Observed traffic with a labeled marker |
| Review | #FFD08A | Ambiguity and missing evidence |
| Error | #FF99AD | Failed operation with explicit status text |

Use solid lines for resolved code, double lines for verified contract boundaries, dotted lines and a question marker for candidate links, and a time marker for observations. Each style includes a text equivalent. Never draw an inferred route as observed traffic. Keep glow clear of labels and suppress animation under reduced motion preferences.

## Interaction acceptance

| State | User can determine |
|---|---|
| No matches | Which authorized scope was searched, whether it was complete and how to change the query |
| Ambiguous target | Which visible candidate to select and why the identity matters |
| Incomplete analysis | Whether a limit, stale input or missing evidence caused the gap and what can be retried |
| Large result | Loaded page size, confirmed lower bound, continuation and available filters |
| Permission failure | That results are unavailable. Clear sensitive local state and preserve concealment. |
| Stale generation | Which revision was examined and whether a refreshed investigation is available |
| Model offline | Which deterministic paths and source records remain inspectable |

Validate keyboard-only completion, zoom at 200%, readable graph labels, screen-reader announcements, focus restoration, reduced motion and a table fallback without WebGL. Target WCAG 2.2 AA. Check normal text at 4.5:1 and essential graphical boundaries at 3:1 against adjoining colors in the rendered interface. Benchmark cold start, selection latency and memory on 1,000, 10,000 and 50,000 element datasets using progressive expansion. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
