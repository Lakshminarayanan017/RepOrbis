import { publicFixture } from "./public-fixture.mjs";
export const provider = {
  "demo/OrderController.java": `package demo;
import org.springframework.web.bind.annotation.*;
import billing.Orders;
@RestController
@RequestMapping("/orders")
class OrderController {
 private final Orders service;
 OrderController(Orders service){this.service=service;}
 @GetMapping("/{id}")
 public String show(@PathVariable String id){
   return service.lookup(id);
 }
}`,
  "billing/Orders.java":
    "package billing; public interface Orders {String lookup(String id);}",
  "billing/OrderService.java": `package billing;
import org.springframework.stereotype.Service;
import storage.OrderRepository;
@Service
public class OrderService implements Orders {
 private final OrderRepository store;
 public OrderService(OrderRepository store){this.store=store;}
 public String lookup(String id){
   return this.store.findByCode(id);
 }
}`,
  "storage/OrderRepository.java": `package storage;
import org.springframework.data.jpa.repository.JpaRepository;
public interface OrderRepository extends JpaRepository<Order,Long> {
 String findByCode(String code);
}`,
  "health.js": "export function healthy(){return true}",
  "openapi.yaml":
    "openapi: 3.1.0\ninfo: {title: Orders API}\npaths:\n  /orders/{id}:\n    get: {operationId: showOrder}",
};
export const javaApp = () =>
  publicFixture(
    [
      {
        "client.js": "export function fetchOrder(){return fetch('/orders/42')}",
      },
      provider,
    ],
    "Java",
  );
