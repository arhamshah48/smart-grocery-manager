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

const nextConfig: NextConfig = {
  // Cache Components stays off: it serves a prerendered shell, which can't carry a per-request nonce.
  typedRoutes: true,
  poweredByHeader: false,
  // CLAUDE.md covers this. Otherwise `next dev` writes its own instructions for AI tools to AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  headers: async () => [{ source: "/(.*)", headers: securityHeaders }],
};

export default nextConfig;
