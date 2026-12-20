# MARK_5.4 public repository graph

Start RepOrbis as described in [account setup](accounts.md). Open [Account](http://127.0.0.1:4317/account) and paste up to 12 public GitHub repository URLs, one per line. Try https://github.com/expressjs/express and https://github.com/jshttp/accepts together. Choose **Analyze public repos**. No installation or sign-in is required for pasted URLs.

## Reading the map

An arrow runs from a consumer to a possible provider. A root package.json dependency name matches a selected repository's package name. Dashed amber connections mark ambiguous providers. Select a node to inspect the pinned manifests on both ends. Possible impact includes one shortest chain per reachable consumer, including indirect matches. Cycles never count the selected repository as its own consumer.

Drag nodes or the background, zoom, or use Fit. Search and press Enter to select a match. Connected only follows dependencies and consumers from the selection. List offers a compact alternative on phones. Escape returns to results. Open repository graph reopens the current analysis.

An isolated node may have missing evidence. Check its status. This analysis excludes private repositories, nested workspaces and source imports. Name matching alone cannot establish installed versions, runtime use, deployment or safety of a change.

[Validation and preview](../../validation/mark-5/graph.md)
