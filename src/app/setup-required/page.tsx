import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/layout/logo";
import { missingEnv } from "@/lib/env";

export const metadata: Metadata = { title: "Setup needed" };

/** Shown on every address until the app has what it needs to run. Names variables, never values. */
export default function SetupRequiredPage() {
  const missing = missingEnv();
  if (missing.length === 0) redirect("/dashboard");

  return (
    <main className="mx-auto grid min-h-dvh max-w-lg content-center gap-6 px-5 py-12">
      <Logo />
      <div className="grid gap-2">
        <h1 className="text-2xl">This app isn&apos;t connected to Supabase yet</h1>
        <p className="text-muted-foreground">
          Add these environment variables, then restart or redeploy the app.
        </p>
      </div>
      <ul className="divide-y divide-border rounded-container border border-border">
        {missing.map((name) => (
          <li key={name} className="px-4 py-3 text-sm break-all">
            <code>{name}</code>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">
        The README explains where to find each value. On your own computer, <code>npm run env:local</code>{" "}
        fills them in.
      </p>
    </main>
  );
}
