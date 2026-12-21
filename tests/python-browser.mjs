import { verifyLanguage } from "./language-browser.mjs";
import { pythonApp } from "./python-fixture.mjs";
await verifyLanguage({
  api: pythonApp(),
  file: /orders\/api.py/,
  method: "get_order",
  count: 3,
  language: "Python",
  target: "normalize",
  labels: [
    "fetchOrder",
    "get_order",
    "load",
    "normalize",
    "4 links",
    "2 candidates",
  ],
  source: "/orders/store.py#L4",
  preview: process.env.RO_PYTHON_PREVIEW,
});
