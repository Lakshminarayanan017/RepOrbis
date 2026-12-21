# MARK_5.10 folder layout and call resolution

In [Account](http://127.0.0.1:4317/account), analyze public repositories, open Code graph and use the Graph layout selector under the node count.

- Folder layout partitions files by the first directory level that varies. Root files appear under / and a shared prefix such as src/ is retained. Each heading counts scanned files. The layout is the default above 1,000 nodes.
- Zoom to folder selects a file and fits its region. Reset view restores the overview. Cross-folder edges remain visible. Use Neighbors to isolate direct connections.
- Network layout places connected file groups near each other. Switching layouts leaves the extracted graph unchanged. Group by file collapses symbols outside the selected file.
- Labels prioritize the selection and avoid nearby labels using estimated text widths. Search or hover for full names.

Folders show repository structure. They may contain unrelated services or several teams' code. Inferring ownership or deployment boundaries requires separate evidence.

## Static call analysis

The parser treats each file as a module to prevent accidental cross-file globals. Intentional script globals may remain unresolved. Relative imports can still link files. The extractor now handles supported const object destructuring, string literal member aliases and class fields initialized with functions. Destructuring requires an identifiable object literal. Computed keys, conditional sources, rest bindings and default values can cause the analyzer to abstain.

A call edge records a static declaration. Later property changes or runtime overrides can change the target. [Package evidence](source-links.md) remains separate from version verification.

[Validation](../../validation/mark-5/folders.md)
