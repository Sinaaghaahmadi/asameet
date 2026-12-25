import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The live Vercel project builds from the repository root. `src` and `public`
// are symlinks to apps/asameet so the Next.js output is produced at `./.next`.
const isVercel = process.env.VERCEL === "1";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const root = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  transpilePackages: ["@asa/auth", "@asa/db", "@asa/ui"],
  outputFileTracingRoot: root,
  ...(isVercel ? {} : { output: "standalone" as const }),
  ...(basePath ? { basePath } : {}),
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
