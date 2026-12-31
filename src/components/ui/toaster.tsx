"use client";

import { useTheme } from "next-themes";
import { Toaster as Sonner } from "sonner";

export function Toaster() {
  const { resolvedTheme } = useTheme();
  return (
    <Sonner
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      position="bottom-right"
      // One at a time, so a stack of them never covers the button someone is reaching for.
      visibleToasts={1}
      // Above the bars, but under menus and dialogs, so it never hides a choice.
      style={{ zIndex: 45 }}
      // Clear of the bottom navigation on phones. Pages end with enough room to scroll past it too.
      mobileOffset={{ bottom: "calc(6.5rem + env(safe-area-inset-bottom))" }}
      toastOptions={{
        style: {
          background: "var(--glass-thick)",
          backdropFilter: "blur(24px) saturate(1.8)",
          color: "var(--foreground)",
          borderColor: "var(--glass-edge)",
          borderRadius: "var(--radius-container)",
          boxShadow: "var(--shadow-popover)",
          fontFamily: "inherit",
          fontSize: "var(--text-sm)",
        },
      }}
    />
  );
}
