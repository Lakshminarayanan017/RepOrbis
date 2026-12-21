import { publicFixture } from "./public-fixture.mjs";
export const go = {
  "orders.go": `package orders
import "net/http"
func register() { http.HandleFunc("GET /orders/{id}", show) }
func show(w http.ResponseWriter, r *http.Request) {
 lookup()
}`,
  "store.go": `package orders
func lookup() { findByCode() }
func findByCode() {}`,
};
export const cs = {
  "OrderController.cs": `using Microsoft.AspNetCore.Mvc;
namespace Shop;
[Route("orders")]
public class OrderController : ControllerBase {
 private readonly OrderService service = new();
 [HttpGet("{id}")]
 public string Show(string id) => service.Lookup(id);
}`,
  "OrderService.cs": `namespace Shop;
public class OrderService {
 public string Lookup(string id) => FindByCode(id);
 private string FindByCode(string id) => id;
}`,
};
export const typedApp = (lang) =>
  publicFixture(
    [
      {
        "client.js": "export function fetchOrder(){return fetch('/orders/42')}",
      },
      lang === "Go" ? go : cs,
    ],
    lang,
  );
