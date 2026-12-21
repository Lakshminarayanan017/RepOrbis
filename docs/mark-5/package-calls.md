# MARK_5.12 cross-repository call candidates

In [Account](http://127.0.0.1:4317/account), analyze a consumer and its possible provider together. Open the consumer's Code graph, expand Cross-repository evidence and choose **Check exported calls**. The provider graph loads on demand. To follow a result, select the caller or open the pinned call and definition links.

## Reading a match

RepOrbis checks the provider's root package version against the consumer's root dependencies range using npm semver. A compatible version, a unique selected provider and a supported entry file are required. The provider scan must return the expected repository and commit. A failed recheck clears earlier links. Each cached graph stores only its own calls and exports. The browser combines the two graphs for the current review.

The scanner follows named, renamed, namespace and default ES imports and supported const CommonJS require bindings. It looks for direct exported functions or supported CommonJS assignments. The public export name can differ from the implementation's local name. The root entry must be an explicit supported source path in exports, exports["."] or main, or the default index.js. It skips calls in detected nested packages, subpath imports, shadowed imports, conditional entry points and ambiguous exports. The scanner records up to 3,000 package calls and shows at most 40 matches per provider. Incomplete tree listings due to truncation or file count limits block matching.

Compatibility does not establish which package was installed. Package aliases, generated outputs, lockfile integrity, registry provenance, deployed artifacts and runtime dispatch still require separate evidence. The function links remain candidates and do not enter [single-revision impact paths](source-impact.md).

## Access

The review uses public repositories only. A network denial message means the server could not contact GitHub. No private access or GitHub App installation is needed for this flow.

[Verification](../../validation/mark-5/package-calls.md)
