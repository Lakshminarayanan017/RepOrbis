import { verifyLanguage } from "./language-browser.mjs";
import { typedApp } from "./typed-fixture.mjs";
for (const [language, file, method, target, source] of [
  ["Go", /orders\.go/, "show", "findByCode", "/store.go#L3"],
  [
    "CSharp",
    /OrderController\.cs/,
    "OrderController.Show",
    "FindByCode",
    "/OrderService.cs#L4",
  ],
]) {
  await verifyLanguage({
    api: typedApp(language === "Go" ? "Go" : "C#"),
    language,
    file,
    method,
    count: 2,
    target,
    labels: ["fetchOrder", method, target, "4 links", "4 candidates"],
    source,
  });
}
