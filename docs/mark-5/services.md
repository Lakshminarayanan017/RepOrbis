# MARK_5.15 API services

Open **Workspace → Services** after scanning public repositories, or try the [local shop example](http://127.0.0.1:4317/account#services-example). Search for `authorizeCard` to inspect the Payments API declaration, Express route, handler, two potential callers and reachable Prisma calls. The example embeds synthetic lines. Public scans link to the file and line at the scanned commit.

## Reading the results

| Status | Evidence in the scanned repository |
| --- | --- |
| Paired | One OpenAPI operation and one Express registration share an HTTP method and path shape. |
| Contract only | No matching registration was detected. Check router mounts, generated code and scan limits. |
| Route only | No matching declaration was detected. Check the contract location and version. |
| Ambiguous | Multiple registrations or declarations share a key. Handler and consumer links are withheld for that row. |

The counters cover the workspace. The service selector narrows the list to operations declared in a specific document. Clear it to find undocumented routes. A document title is a display label. Several services can live in one repository and a single service can span repositories.

## Evidence boundaries

The scanner considers up to eight openapi or swagger JSON or YAML files per repository, up to 128 KiB each. It extracts up to 250 inline operations per OpenAPI 3.0 or 3.1 document. References are never fetched. Review skipped items and partial scans before interpreting gaps.

Simple path parameters such as `/orders/{id}` and `/orders/:orderId` share a shape. Matching does not validate schemas, host names, gateway rewrites or deployed versions. A literal fetch site is a possible caller. The same path may serve different traffic in different environments.

From each detected handler the view follows local call edges up to six hops with a 500-node traversal budget. It shows a shortest path to supported direct Prisma client calls. A reachable write can be conditional and a read can be discarded. No query results are retrieved. Wrappers, dynamic dispatch and unsupported clients can leave gaps.

[Validation record](../../validation/mark-5/services.md) · [Network overview](network.md)
