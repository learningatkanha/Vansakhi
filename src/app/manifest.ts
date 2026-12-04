import type { MetadataRoute } from "next";

/** Lets Vansakhi be installed on a phone's home screen, opening full-screen like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Vansakhi",
    short_name: "Vansakhi",
    description: "The team's field journal for the forest: sightings, photos and journal entries in one place.",
    start_url: "/",
    display: "standalone",
    background_color: "#ecefe8",
    theme_color: "#264d30",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
