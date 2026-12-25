/**
 * Vercel currently builds the asameet project from the repository root.
 * After the Turborepo split, Next.js writes apps/asameet/.next, so this
 * copies that output (and public assets) to the root paths Vercel expects.
 */
import { cpSync, existsSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const appRoot = path.join(root, "apps", "asameet");
const appNext = path.join(appRoot, ".next");
const appPublic = path.join(appRoot, "public");

if (!existsSync(appNext)) {
  console.error("[hoist-asameet-output] apps/asameet/.next is missing");
  process.exit(1);
}

rmSync(path.join(root, ".next"), { recursive: true, force: true });
cpSync(appNext, path.join(root, ".next"), { recursive: true });

if (existsSync(appPublic)) {
  rmSync(path.join(root, "public"), { recursive: true, force: true });
  cpSync(appPublic, path.join(root, "public"), { recursive: true });
}

console.log("[hoist-asameet-output] copied apps/asameet/.next and public to the repo root");
