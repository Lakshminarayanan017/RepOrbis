# MARK_5.9 public source links

Open [Account](http://127.0.0.1:4317/account). Analyze https://github.com/expressjs/express and https://github.com/jshttp/accepts together. Select Express, choose Code graph and expand Cross-repository evidence.

## Following a dependency

The consumer's root dependency name must match a selected provider's root package name. RepOrbis lists literal import, type-only import, re-export or require sites for that package, including supported scoped names and subpaths. Select a site to focus its file. Follow the source line and both manifest links to check the pinned commits. Explore opens the provider's own graph and rechecks public access. Back returns to the previous graph, up to 12 steps within Code graph.

Provider matches remain candidates. Neither a literal import nor matching names establish the installed version or runtime use. Multiple providers are marked ambiguous. Built-in modules, relative paths and shadowed require functions are excluded from package evidence. Nested workspace boundaries, aliases and package export maps are not resolved. The scanner retains up to 3,000 package references and the panel displays up to 40 per package. The cache stores only the consumer's extracted facts. Provider names are joined from the current public selection.

## Express routes

Choose Express routes in the relationship filter. Search by method or literal path. A route candidate links a file to a registration, and a handler candidate links that registration to an identified inline or local handler. Supported forms include Express default imports, literal require calls, Router creation and calls to the recognizable local createApplication factory in lib/express.js. The adapter follows a limited set of chained registrations and looks for slash-prefixed literal paths with handlers.

These links describe possible registrations. The scan does not establish mounted paths, execution order or live endpoints. Computed paths, dynamically supplied handlers, reassigned bindings, custom wrappers and framework lookalikes can create gaps or misleading candidates. Tests and examples can register their own routes.

## Interpreting call counts

The unresolved calls panel separates static call counts by path heuristics for tests, examples and other source. Other source can include tooling. Test hooks without compiler bindings stay unresolved. Literal property lookups and some method aliases can resolve when the compiler identifies one implementation. A route link is separate from a resolved call.

[Previous graph behavior](callbacks.md) · [Verification](../../validation/mark-5/source-links.md)
