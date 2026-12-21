const sources = {
  payments: `export function charge(){}
 function retryPayment(){charge()}
 function renewPlan(){charge()}`,
  checkout: `import {charge} from 'payments';
 export function placeOrder(){charge()}
 function createInvoice(){placeOrder()}
 function confirmCart(){placeOrder()}`,
  storefront: `import {placeOrder} from 'checkout';
 export function buyNow(){placeOrder()}
 function submitOrder(){buyNow()}`,
  subscriptions: `import {charge} from 'payments';
 function billCustomer(){charge()}`,
};
// Additional synthetic workflows for the bundled network example.
const flows = {
  payments: [
    "authorizeCard",
    "validateToken",
    "reserveFunds",
    "settleLedger",
    "issueReceipt",
    "refundOrder",
    "verifyMerchant",
    "recordTransfer",
  ],
  checkout: [
    "prepareCart",
    "applyCoupon",
    "quoteShipping",
    "confirmAddress",
    "calculateTax",
    "holdStock",
    "saveOrder",
    "notifyBuyer",
  ],
  storefront: [
    "browseCatalog",
    "loadProduct",
    "checkInventory",
    "addToBasket",
    "startCheckout",
    "viewReceipt",
    "trackDelivery",
    "requestRefund",
  ],
  subscriptions: [
    "enrollMember",
    "scheduleRenewal",
    "checkTrial",
    "updatePlan",
    "previewInvoice",
    "syncBilling",
    "pauseAccount",
    "cancelPlan",
  ],
};
const documents = {};
for (const [repo, names] of Object.entries(flows)) {
  const declared = names.slice();
  if (repo === "payments") declared.push("voidPayment");
  if (repo === "storefront") declared.pop();
  documents[repo] = [
    "openapi: 3.1.0",
    "info:",
    "  title: " + repo[0].toUpperCase() + repo.slice(1) + " API",
    "  version: 1.0.0",
    "paths:",
    ...declared.flatMap((op) => [
      "  /api/" + repo + "/" + op + ":",
      "    post:",
      "      operationId: " + op,
      "      responses:",
      "        '200': {description: OK}",
    ]),
  ].join("\n");
  const root = {
    payments: "charge",
    checkout: "placeOrder",
    storefront: "buyNow",
    subscriptions: "billCustomer",
  }[repo];
  sources[repo] += "\nimport express from 'express';\nconst app=express();";
  sources[repo] +=
    "\nimport {PrismaClient} from '@prisma/client';\nconst db=new PrismaClient();";
  const downstream = {
    payments: "subscriptions",
    checkout: "payments",
    storefront: "checkout",
    subscriptions: "payments",
  }[repo];
  names.forEach((name, i) => {
    const cap = name[0].toUpperCase() + name.slice(1);
    const path = "/api/" + repo + "/" + name;
    const target = "/api/" + downstream + "/" + flows[downstream][i];
    sources[repo] +=
      "\n" +
      [
        "function read" +
          cap +
          "(){return db." +
          {
            payments: "payment",
            checkout: "order",
            subscriptions: "plan",
            storefront: "product",
          }[repo] +
          ".findMany()}",
        "function check" + cap + "(){return read" + cap + "()}",
        "function log" +
          cap +
          "(){read" +
          cap +
          "();return db.auditEvent.create({data:{}})}",
        "function " +
          name +
          "(){check" +
          cap +
          "();log" +
          cap +
          "();" +
          (i === 0 ? root + "();" : names[i - 1] + "();") +
          "}",
        "function send" +
          cap +
          "(){return fetch('" +
          target +
          "',{method:'POST'})}",
        "function handle" + cap + "(){" + name + "();send" + cap + "()}",
        "app.post('" + path + "',handle" + cap + ");",
      ].join("\n");
  });
}
const results = Object.keys(sources).map((key, i) => ({
  name: "shop/" + key,
  sha: String(i + 1).repeat(40),
  language: "JavaScript",
  status: "Root manifest read",
  packageName: key,
  dependencies: i ? [i === 2 ? "checkout" : "payments"] : [],
  evidence: { version: "1.2.0", entry: "index.js" },
}));
const edges = results.flatMap((r) =>
  r.dependencies.map((pkg) => ({
    pkg,
    from: r.name,
    to: "shop/" + pkg,
    compatibility: "compatible",
    ambiguous: false,
  })),
);
export { sources, results, edges, documents };
