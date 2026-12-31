"use client";

import { useTheme } from "next-themes";
import { Toaster as Sonner } from "sonner";

export function Toaster() {
  const { resolvedTheme } = useTheme();
  return (
    <Sonner
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      position="bottom-right"
      // Clear of the bottom navigation on phones.
      mobileOffset={{ bottom: "calc(5rem + env(safe-area-inset-bottom))" }}
      toastOptions={{
        style: {
          background: "var(--popover)",
          color: "var(--foreground)",
          borderColor: "var(--border)",
          borderRadius: "var(--radius-container)",
          boxShadow: "var(--shadow-popover)",
          fontFamily: "inherit",
          fontSize: "var(--text-sm)",
        },
      }}
    />
  );
}
