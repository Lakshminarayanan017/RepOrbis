import { publicFixture } from "./public-fixture.mjs";
export { names, origin, urls } from "./public-fixture.mjs";
export const repos = [
  { "client.js": "export function fetchOrder(){return fetch('/orders/42')}" },
  {
    "orders/api.py": `from fastapi import FastAPI
from .store import load as read_order
app = FastAPI()
@app.get("/orders/{key}")
async def get_order(key):
    return read_order(key)
`,
    "orders/store.py": `def load(key):
    return normalize(key)

def normalize(key):
    return str(key)
`,
    "orders/__init__.py": "",
    "openapi.yaml":
      "openapi: 3.1.0\ninfo: {title: Orders API}\npaths:\n  /orders/{id}:\n    get: {operationId: getOrder}",
    "health.js": "export function healthy(){return true}",
  },
];
export function pythonApp() {
  return publicFixture(repos, "Python");
}
