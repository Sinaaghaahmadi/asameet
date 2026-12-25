import { readdirSync, readFileSync, statSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { isProtectedPage } from "@asa/auth/gates";

const ROOT = path.resolve(__dirname, "..");

function walk(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, acc);
    else if (/\.(ts|tsx|js|mjs)$/.test(name) && !name.endsWith(".test.ts")) acc.push(full);
  }
  return acc;
}

describe("P0 security", () => {
  it("protects every meeting room path", () => {
    expect(isProtectedPage("/meet/meet-p0standup")).toBe(true);
  });

  it("does not ship hardcoded Supabase JWTs or project URLs", () => {
    const files = walk(path.join(ROOT, "src"));
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      expect(text).not.toMatch(/eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9/);
      expect(text).not.toMatch(/supabase\.co/);
    }
  });

  it("requires a session token on meeting and AI routes", () => {
    const meeting = readFileSync(path.join(ROOT, "src/app/api/meetings/[id]/route.ts"), "utf8");
    const token = readFileSync(path.join(ROOT, "src/app/api/meetings/[id]/token/route.ts"), "utf8");
    const ai = readFileSync(path.join(ROOT, "src/app/api/ai/route.ts"), "utf8");
    expect(meeting).toContain("requireToken");
    expect(token).toContain("requireToken");
    expect(token).toContain("api_meeting_action");
    expect(ai).toContain("requireToken");
  });
});
