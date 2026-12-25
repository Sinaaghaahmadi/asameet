import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Vercel builds this project from the repository root. The Next.js app lives
// in apps/asameet; this file lets the root builder package that output.
const isVercel = process.env.VERCEL === "1";
const root = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  transpilePackages: ["@asa/auth", "@asa/db", "@asa/ui"],
  outputFileTracingRoot: root,
  ...(isVercel ? {} : { output: "standalone" as const }),
};

export default nextConfig;
