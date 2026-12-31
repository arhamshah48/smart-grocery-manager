/**
 * Stands in for Open Food Facts while the end-to-end tests run, so they don't depend on what
 * strangers write there or send it traffic. The products are made up.
 */
import { createServer } from "node:http";

const PORT = 4010;

const PRODUCTS = {
  // Complete, with a brand in front of its name.
  "0068700011825": {
    product_name: "Dairy maid 2% milk",
    brands: "Dairy Maid, Maid Foods",
    quantity: "2 L",
    categories_tags: ["en:dairies", "en:milks"],
  },
  // Nothing but a name, which is common.
  4006381333931: { product_name: "Roasted seaweed" },
};
/** The catalogue fails for this one. */
const BROKEN = "5901234123457";

createServer((request, response) => {
  const barcode = /^\/api\/v2\/product\/(\d+)\.json/.exec(request.url ?? "")?.[1] ?? "";
  const send = (status, body) =>
    response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));
  if (barcode === BROKEN) return send(503, {});
  const product = PRODUCTS[barcode];
  if (!product) return send(404, { code: barcode, status: 0, status_verbose: "product not found" });
  return send(200, { code: barcode, status: 1, product });
}).listen(PORT);
