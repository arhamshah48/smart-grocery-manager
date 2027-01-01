interface CspOptions {
  nonce: string;
  /** Where live updates come from. Nothing until the app is set up. */
  supabaseUrl?: string;
  /** Whether pages check that a person is filling them in. */
  hasCaptcha?: boolean;
  isDevelopment: boolean;
  isHttps: boolean;
}

export function contentSecurityPolicy(options: CspOptions): string {
  const { nonce, supabaseUrl, hasCaptcha, isDevelopment, isHttps } = options;
  const directives = [
    "default-src 'self'",
    // React needs eval for its error overlay in development only.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDevelopment ? " 'unsafe-eval'" : ""}`,
    // Radix and Sonner position things with style attributes, which can't carry a nonce.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    // The browser talks only to this app, and listens to Supabase for changes.
    `connect-src 'self'${supabaseUrl ? ` ${new URL(supabaseUrl).origin.replace(/^http/, "ws")}` : ""}${isDevelopment ? " ws:" : ""}`,
    // The offline page. 'strict-dynamic' would otherwise keep it from starting.
    "worker-src 'self'",
    ...(hasCaptcha ? ["frame-src https://challenges.cloudflare.com"] : []),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isHttps ? ["upgrade-insecure-requests"] : []),
  ];
  return directives.join("; ");
}
