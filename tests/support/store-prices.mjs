/**
 * Stands in for HuntPrice while the end-to-end tests run, so they don't depend on this week's
 * prices or send it traffic. The shape and the oddities are its own. The prices are made up.
 */
import { createServer } from "node:http";

const PORT = 4012;

const STORES = ["Walmart", "FreshCo", "Voila", "Loblaws"];
const PRODUCTS = {
  plantains: {
    // Something else that happens to have the word in its name.
    FreshCo: ["Big Banana Frozen Plantain Tostones", 0.99, "312 g"],
    Walmart: ["Plantain, Sold in Singles, 0.25 - 0.35 KG", 1.04, "1 ea"],
    Voila: ["Banana Plantain 1 Count", 1.79, "1 Unit (est.)"],
  },
  "basmati rice": {
    Walmart: ["Small Basmati Rice 150 grams", 0.98, "1 ea"],
    Loblaws: [
      "Prepared in Canada\n\nQuality Priya Extra Long Grain Aged Himalayan Basmati Rice In A Reusable Bag\n\n3.63 kg, $0.30/100g",
      10.95,
      "3.63 kg",
    ],
  },
  okra: { FreshCo: ["Okra", 3.74, "0.34 kg"], Walmart: ["Okra", 2.5, "/lb"] },
};
/** The service fails for anything with this in its name. */
const BROKEN = "broken";

createServer(async (request, response) => {
  let body = "";
  for await (const chunk of request) body += chunk;
  const send = (status, answer) =>
    response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(answer));
  if (request.method !== "POST" || request.url !== "/api/v1/compare") return send(404, {});
  const { items, city } = JSON.parse(body);
  const name = items[0].name;
  if (name.includes(BROKEN)) return send(503, {});
  const found = PRODUCTS[name] ?? {};
  return send(200, {
    stores: STORES.map((store) => ({
      store,
      address: `1 Main St, ${city}`,
      found_items: found[store]
        ? [
            {
              search_name: name,
              product_name: found[store][0],
              unit_price: found[store][1],
              size: found[store][2],
            },
          ]
        : [],
      missing_items: found[store] ? [] : [name],
    })),
    last_updated: "December 27, 2026",
  });
}).listen(PORT);
