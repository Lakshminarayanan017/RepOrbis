# MARK_5.14 workspace network

[Open the local example](http://127.0.0.1:4317/account#network-example) while the server is running. The example contains four synthetic repositories. For a public workspace, analyze the selected repositories and choose Workspace, Build workspace graph, then Network overview. The overview is available even when there are no matching package calls, provided the scan produced nodes.

## Explore a request

1. Select HTTP candidates. Search for sendPrepareCart and press Enter.
2. In Network evidence, choose POST /api/payments/authorizeCard to inspect the route registration. In All connections you can follow the handler candidate as well.
3. Use the mouse wheel or zoom buttons, drag to pan and choose Fit network to reset. Search shows the first 40 matches. The side panel lists up to 50 incident links.
4. Switch to [Impact paths](workspace.md) to trace static and tentative package calls. HTTP matches never become impact paths.

## Evidence boundaries

Each region represents a repository. Files and their symbols start together. For up to 1,800 nodes the layout adjusts positions using local connections and nearby nodes. Larger workspaces use deterministic file placement. This grouping cannot establish actual service ownership or deployment boundaries.

The JS/TS extractor looks for unshadowed fetch calls with literal root-relative paths. The default method is GET. An explicit method must be a supported literal in a simple options object. Dynamic targets, query strings, absolute URLs, spreads and ambiguous method definitions are skipped. Request metadata contains caller ID, method and path, and source line. The browser joins a request to a single matching Express registration by exact method and path among the scanned repositories. Duplicate registrations remain ambiguous. A missing route may reflect partial coverage. Hostnames, gateway rewrites, mount prefixes and running versions remain unverified.

Curves represent scanned relationships. Pink dashed lines denote HTTP candidates, amber dashed lines denote package calls. Above 14,000 filtered links the background samples edges and the selected node retains all incident lines. Counts refer to the filtered dataset. Links on real scans use the pinned revision. Example source appears inline.

[Validation and limits](../../validation/mark-5/network.md)
