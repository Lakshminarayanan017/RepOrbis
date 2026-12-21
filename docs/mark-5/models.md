# MARK_5.17 Data models and tracing

Open **Workspace → Services → Data models** after scanning public repositories. In the [local shop example](http://127.0.0.1:4317/account#services-example), choose **Data models**, select Payment and follow the AuditEvent[] relation. Select **Trace logAuthorizeCard** to inspect what that function can reach. **Back to models** restores the selected model.

## Reading the evidence

Search by repository, file, model or mapped table. Each field has a source line. A question mark marks an optional field and square brackets mark a list. A model type in the same schema file becomes a navigation button. The ID label covers single-field @id declarations. Composite keys, migrations and cross-file relation resolution are outside this parser.

Access sites come from supported direct Prisma calls. Matches require one model in the same repository with the corresponding delegate name. Incomplete schema discovery or a duplicate delegate withholds links. Multiple clients and generated packages can still make a match uncertain. Identical explicit @@map table names in other repositories appear separately for investigation. They never merge callers or establish that two deployments share a database.

The scanner reads up to eight .prisma files per revision, each up to 128 KiB. It keeps model and field metadata, line numbers and simple mapped table identifiers. It discards datasource values, defaults and raw schema text. It supports multiline model blocks with one field per line. Unsupported block comments, duplicate declarations, invalid field lines and unsupported table names can cause a file to be skipped. Limits are 500 models and 5,000 fields per scan. This is a static subset of the schema language.

## Changes to earlier tracing rules

The [request flow view](flow.md) now matches a literal path segment against an Express parameter such as /orders/:id. If two supported routes overlap, the request becomes a gap. No matching order is inferred. A branch count above 256 also withholds the match. Unsupported router mounts, patterns and runtime rewrites can still affect real traffic.

The [earlier package benchmark](../../validation/mark-5/public-flow.md) missed a function created with new Function. A const binding using the unshadowed constructor with literal arguments now supplies a candidate declaration. RepOrbis does not run or trace the body string.

Graph scans now consider up to 320 JS/TS files of at most 128 KiB each, within the existing 4 MiB source budget. The graph limits are 10,000 nodes and 22,000 edges. Single-file inspection retains its 64 KiB limit. The cache profile changed so older graphs cannot bypass the new scanner.

[Measurements and reproduction](../../validation/mark-5/models.md)
