import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Smart Grocery Manager",
    short_name: "Groceries",
    description: "Keep track of your household's groceries, shopping, spending and meals.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#f4f8f2",
    theme_color: "#f4f8f2",
    categories: ["food", "lifestyle", "productivity"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
