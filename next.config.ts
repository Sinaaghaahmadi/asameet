import type { NextConfig } from "next";

// Build targets:
//   VERCEL=1  → Vercel's own builder (must NOT use standalone output: it
//               relocates the node-file-trace manifests and the builder then
//               fails with ENOENT next-server.js.nft.json)
//   otherwise → self-hosted Node/Docker, which needs standalone
//
// The old STATIC_EXPORT target (GitHub Pages demo with an in-browser fake
// API) was retired when real accounts arrived: the app now requires the
// server API on every screen past the landing page.
const isVercel = process.env.VERCEL === "1";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  ...(isVercel ? {} : { output: "standalone" as const }),
  ...(basePath ? { basePath } : {}),
  async redirects() {
    // Old marketing routes (pre-v4 site) now live as sections of the v4 landing page.
    const to = (hash: string) => ({ destination: `/?landing=1#${hash}`, permanent: true });
    return [
      { source: "/pricing", ...to("pricing") },
      { source: "/features", ...to("features") },
      { source: "/faq", ...to("faq") },
      { source: "/install", ...to("install") },
      { source: "/about", ...to("about") },
      { source: "/contact", ...to("contact") },
    ];
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/:dir(fonts|icons)/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
