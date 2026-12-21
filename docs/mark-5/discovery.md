# MARK_5.5 public source discovery

In [Account](http://127.0.0.1:4317/account), analyze a public URL such as https://github.com/expressjs/express. Select a repository on the [map](graph.md) and choose **Files**. Search for index.js, inspect its imports and follow a candidate into another file. Line numbers open the source pinned to the displayed commit. Switch to Map to choose another repository.

## Reading coverage

- Language counts use extensions. Project markers identify files such as nested package.json, pnpm-workspace.yaml or Next configuration. They suggest possible roots and tooling. No workspace membership is inferred.
- Inventory includes at most 5,000 regular files from an 8 MB recursive tree response. Truncated results and local overflow are flagged. Larger responses fail. Generated and vendor paths are excluded by common names only. Symlinks, submodules and unsupported paths are skipped.
- Inspect one UTF-8 JS or TS file at a time, including JSX and TSX, up to 64 KiB. Anonymous GitHub access costs three requests per tree and four per inspection. The server rechecks public visibility and tree membership each time and verifies blob identity before parsing.
- The TypeScript parser runs in a bounded worker thread. It never imports or executes the scanned project. A worker is not a hostile-code sandbox. No customer or private data is supported.
- Outlines show up to 250 selected named declarations and 150 literal imports, re-exports or require calls. Candidate paths use relative filenames and index conventions. Shadowed require calls, aliases and runtime resolution need further analysis. The repo map still uses manifest evidence.
- No durable indexing or resume is implemented. Leaving Files discards the view. Retry repeats a failed request.

[Verification](../../validation/mark-5/discovery.md)
