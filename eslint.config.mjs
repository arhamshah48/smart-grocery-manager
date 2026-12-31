import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "no-console": "error",
    },
  },
  {
    // Components ask services for data. They never talk to Supabase or read secrets themselves.
    files: ["src/components/**", "src/hooks/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/lib/supabase/*", "@supabase/*", "@/lib/env"],
              message: "Go through a service or a server action.",
            },
          ],
        },
      ],
    },
  },
  { files: ["scripts/**", "src/lib/logger.ts"], rules: { "no-console": "off" } },
  globalIgnores([
    ".next/**",
    "next-env.d.ts",
    "src/types/database.ts",
    "playwright-report/**",
    "test-results/**",
    "coverage/**",
    "supabase/**",
  ]),
]);
