import type { NextConfig } from "next";

// The Content Security Policy needs a fresh nonce per request, so src/proxy.ts sets it.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // The camera is for barcode and receipt scanning.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" },
];

/** Files the reader opens while running, which a deployment would otherwise leave out. */
const RECEIPT_READER = [
  "node_modules/tesseract.js/src/**",
  "node_modules/tesseract.js-core/package.json",
  "node_modules/tesseract.js-core/tesseract-core{,-simd,-relaxedsimd}{,-lstm}.{js,wasm}",
  "node_modules/{bmp-js,is-url,regenerator-runtime,wasm-feature-detect}/**",
  "node_modules/@tesseract.js-data/eng/4.0.0_best_int/**",
];

const nextConfig: NextConfig = {
  // Cache Components stays off: it serves a prerendered shell, which can't carry a per-request nonce.
  typedRoutes: true,
  poweredByHeader: false,
  // CLAUDE.md covers this. Otherwise `next dev` writes its own instructions for AI tools to AGENTS.md.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // A receipt can be 4 MB, and the form around it adds a little. Vercel's own limit is 4.5 MB.
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  // It starts its own worker thread from a file, so it has to stay a file.
  serverExternalPackages: ["tesseract.js"],
  // Each page whose actions read a photo needs its own line. Without it, reading works on a
  // computer and fails once deployed. The star stands for the page's [receiptId], because square
  // brackets mean something else in these patterns.
  outputFileTracingIncludes: {
    "/inventory/receipts/*": RECEIPT_READER,
    "/expenses/splits/new": RECEIPT_READER,
  },
  headers: async () => [{ source: "/(.*)", headers: securityHeaders }],
};

export default nextConfig;
