import { readdirSync, readFileSync, statSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "..");

function walk(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, acc);
    else if (/\.(ts|tsx|js|mjs)$/.test(name) && !name.endsWith(".test.ts")) acc.push(full);
  }
  return acc;
}

describe("Asatalk P0 security", () => {
  it("does not ship hardcoded secrets", () => {
    const files = walk(path.join(ROOT, "src"));
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      expect(text).not.toMatch(/eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9/);
      expect(text).not.toMatch(/BO_sNpBOTWfN-UmlGvDS8nuq2NZ8RzWcRtDqOjbJ/);
    }
  });

  it("uses password login on the primary auth route", () => {
    const auth = readFileSync(path.join(ROOT, "src/app/api/auth/route.ts"), "utf8");
    expect(auth).toContain("api_login");
    expect(auth).not.toContain("invite_required");
  });
});
