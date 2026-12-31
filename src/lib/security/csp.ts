interface CspOptions {
  nonce: string;
  isDevelopment: boolean;
  isHttps: boolean;
}

export function contentSecurityPolicy({ nonce, isDevelopment, isHttps }: CspOptions): string {
  const directives = [
    "default-src 'self'",
    // React needs eval for its error overlay in development only.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDevelopment ? " 'unsafe-eval'" : ""}`,
    // Radix and Sonner position things with style attributes, which can't carry a nonce.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    // The browser talks only to this app. Realtime will need the Supabase address here in phase 6.
    `connect-src 'self'${isDevelopment ? " ws:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isHttps ? ["upgrade-insecure-requests"] : []),
  ];
  return directives.join("; ");
}
