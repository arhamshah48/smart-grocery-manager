import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { Connection } from "@/components/layout/connection";
import { ThemeProvider } from "@/components/layout/theme-provider";
import { Toaster } from "@/components/ui/toaster";
import "./globals.css";

const mona = localFont({
  src: "./fonts/mona-sans-latin.woff2",
  weight: "200 900",
  variable: "--font-mona",
  declarations: [{ prop: "font-stretch", value: "75% 125%" }],
});

export const metadata: Metadata = {
  title: { default: "Smart Grocery Manager", template: "%s | Smart Grocery Manager" },
  description: "Keep track of your household's groceries, shopping, spending and meals.",
  applicationName: "Smart Grocery Manager",
  appleWebApp: { capable: true, title: "Groceries", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/icon.svg", type: "image/svg+xml", sizes: "any" },
    ],
    apple: "/apple-touch-icon.png",
  },
  // Every page is private to a household, or a way in to one.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f8f2" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1711" },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    // The theme script sets a class on <html> before React starts.
    <html lang="en" className={mona.variable} suppressHydrationWarning>
      <body className="font-sans">
        <ThemeProvider nonce={nonce}>
          <div aria-hidden data-glow className="fixed inset-0 -z-10 glow" />
          {children}
          <Connection />
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
