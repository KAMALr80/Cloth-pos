import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Thaan POS", short_name: "Thaan", start_url: "/", display: "standalone", background_color: "#f3f5f8", theme_color: "#182b5c",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
