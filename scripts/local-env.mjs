// Writes .env.local for the local Supabase stack. Run it after `npm run db:start`.
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";

const target = ".env.local";
if (existsSync(target) && !process.argv.includes("--force")) {
  console.error(`${target} already exists. Run with --force to replace it.`);
  process.exit(1);
}

const output = execFileSync("npx", ["supabase", "status", "--output", "json"], {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "ignore"],
});
const status = JSON.parse(output.slice(output.indexOf("{")));

writeFileSync(
  target,
  [
    "SITE_URL=http://localhost:3000",
    `NEXT_PUBLIC_SUPABASE_URL=${status.API_URL}`,
    `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${status.PUBLISHABLE_KEY}`,
    "",
  ].join("\n"),
);
console.log(`Wrote ${target} for ${status.API_URL}`);
