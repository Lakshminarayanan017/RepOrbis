# MARK_5.11 tracing incoming dependencies

Open [Account](http://127.0.0.1:4317/account), analyze a public project and choose Code graph. Select a file, function, callback or method and choose **Trace impact**. The view uses the full scanned revision, including links hidden by the current filter or collapsed file groups.

| Selection | Static paths | Candidate paths |
|---|---|---|
| File | Incoming imports | At least one CommonJS require candidate |
| Function, method or callback | Incoming static calls | At least one CommonJS call candidate |

Each row represents one distinct dependent. A curve summarizes its path to the change target. Select a row to inspect the caller or importer at each step. The source links use the scanned commit and the line containing each dependency. Inspect opens that dependent in the code graph. The back button preserves the previous graph selection, filters and zoom.

## Reading the results

The traversal follows edges backwards and visits each node once per pass. It first collects shortest static paths and then shortest paths allowing candidates. A static path takes priority even when a speculative shortcut is shorter. Direct and indirect counts describe the chosen paths. Candidate counts overlap those categories. Counts cover the entire scan while the bottom counter reflects search and filters.

Recursive paths cannot reintroduce the starting node. Repeated call sites and alternate paths do not increase dependent counts. An equal-length tie uses the first path in scan order. The proof shows one path, with ten steps per page. Results are paged six at a time.

File ownership, definitions, route registrations and package name matches do not establish calls. Trace impact stays inside the selected repository revision. [Cross-repository package evidence](source-links.md) remains available separately. Unknown dynamic targets, excluded files and runtime overrides can hide dependents. An empty result cannot certify a safe change.

[Verification](../../validation/mark-5/source-impact.md) · [Folder layout](folders.md)
