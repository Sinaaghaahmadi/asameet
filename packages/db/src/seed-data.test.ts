import { describe, expect, it } from "vitest";
import { SEED_CHATS, SEED_MEETINGS, SEED_USERS, formatSeedReport } from "./seed-data";

describe("P0 seed data", () => {
  it("includes Persian and English accounts with unique usernames and emails", () => {
    expect(SEED_USERS.length).toBeGreaterThanOrEqual(8);
    const usernames = new Set(SEED_USERS.map((u) => u.username));
    const emails = new Set(SEED_USERS.map((u) => u.email));
    expect(usernames.size).toBe(SEED_USERS.length);
    expect(emails.size).toBe(SEED_USERS.length);
    expect(SEED_USERS.some((u) => u.locale === "fa")).toBe(true);
    expect(SEED_USERS.some((u) => u.locale === "en")).toBe(true);
    expect(SEED_USERS.some((u) => u.role === "admin")).toBe(true);
    for (const user of SEED_USERS) {
      expect(user.password.length).toBeGreaterThanOrEqual(8);
      expect(user.email).toMatch(/@/);
    }
  });

  it("seeds chats and login-only meetings", () => {
    expect(SEED_CHATS.length).toBeGreaterThan(0);
    expect(SEED_MEETINGS.every((m) => m.link.startsWith("meet-"))).toBe(true);
    const report = formatSeedReport();
    for (const user of SEED_USERS) {
      expect(report).toContain(user.username);
      expect(report).toContain(user.email);
      expect(report).toContain(user.password);
    }
  });
});
