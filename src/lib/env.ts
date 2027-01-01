import { z } from "zod";

/** Next.js only inlines `NEXT_PUBLIC_` values that are written out in full, so each one is named here. */
const supabaseSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
});

function readSupabaseEnv() {
  return supabaseSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
}

/** Names of required variables that are missing or malformed. Empty when the app can run. */
export function missingEnv(): string[] {
  const result = readSupabaseEnv();
  return result.success ? [] : [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
}

export function supabaseEnv() {
  const result = readSupabaseEnv();
  if (!result.success) {
    throw new Error(
      `Missing or invalid environment variables: ${missingEnv().join(", ")}. See .env.example.`,
    );
  }
  return {
    url: result.data.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey: result.data.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  };
}

/** Works without any settings. The user agent is how the catalogue can reach whoever runs this app. */
export function openFoodFactsEnv() {
  return {
    url: z
      .url()
      .parse(process.env.OPEN_FOOD_FACTS_URL || "https://world.openfoodfacts.org")
      .replace(/\/+$/, ""),
    userAgent: process.env.OPEN_FOOD_FACTS_USER_AGENT || "grocery-inventory-app/1.0",
  };
}

/** Works without any settings. Nothing is looked up for a household that hasn't chosen its city. */
export function storePricesEnv() {
  return {
    url: z
      .url()
      .parse(process.env.HUNTPRICE_URL || "https://huntprice.ca")
      .replace(/\/+$/, ""),
    userAgent: "grocery-list-app/1.0",
  };
}

/** The assistant's AI. Nothing without a key, and everything else works without it. */
export function assistantEnv() {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return undefined;
  return {
    apiKey,
    model: process.env.ASSISTANT_MODEL || "claude-opus-5-6",
    baseUrl: process.env.ASSISTANT_URL || undefined,
  };
}

/** For emails the app sends itself, which are invitations. Nothing without both, and links are copied by hand. */
export function emailEnv() {
  const { RESEND_API_KEY: apiKey, EMAIL_FROM: from } = process.env;
  if (!apiKey || !from) return undefined;
  return { apiKey, from, url: process.env.RESEND_URL || "https://api.resend.com" };
}

/** Only for telling Supabase a visitor's address. See `fetchForwarding`. */
export function supabaseSecretKey(): string | undefined {
  return process.env.SUPABASE_SECRET_KEY || undefined;
}

/**
 * The app's own address, for links in emails and invitations. It never comes from the
 * request's Host header, because whoever sends the request controls that.
 */
export function siteUrl(): string {
  const configured = process.env.SITE_URL;
  if (configured) return z.url().parse(configured).replace(/\/+$/, "");

  const vercelHost =
    process.env.VERCEL_ENV === "production"
      ? process.env.VERCEL_PROJECT_PRODUCTION_URL
      : process.env.VERCEL_URL;
  return vercelHost ? `https://${vercelHost}` : "http://localhost:3000";
}
