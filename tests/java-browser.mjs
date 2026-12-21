import { verifyLanguage } from "./language-browser.mjs";
import { javaApp } from "./java-fixture.mjs";
await verifyLanguage({
  api: javaApp(),
  file: /OrderController.java/,
  method: "OrderController.show",
  count: 4,
  language: "Java",
  target: "findByCode",
  labels: [
    "fetchOrder",
    "OrderController.show",
    "OrderService.lookup",
    "OrderRepository.findByCode",
    "controller",
    "service",
    "repository",
    "4 links",
    "4 candidates",
  ],
  source: "/storage/OrderRepository.java#L4",
  preview: process.env.RO_JAVA_PREVIEW,
});
