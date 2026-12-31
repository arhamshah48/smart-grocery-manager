"use client";

import "./globals.css";

/** The last resort, for when the layout itself fails. It can't rely on anything the layout provides. */
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en">
      <body className="font-sans">
        <main className="mx-auto grid min-h-dvh max-w-md content-center justify-items-start gap-4 px-5">
          <title>Something went wrong</title>
          <h1 className="text-2xl">Smart Grocery Manager couldn&apos;t load</h1>
          <p className="text-muted-foreground">Your data is safe. Check your connection, then try again.</p>
          <button
            type="button"
            onClick={() => retry()}
            className="h-11 rounded-control bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
