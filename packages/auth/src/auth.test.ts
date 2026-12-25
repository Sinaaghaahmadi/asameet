import { describe, expect, it } from "vitest";
import { parseLoginIdentifier, isStrongPassword } from "./identifiers";
import { enabledAuthMethods, getOtpProvider, getPasswordProvider } from "./providers";
import { hasSessionCookie, isPublicApiPath, isProtectedPage } from "./gates";

describe("password auth identifiers", () => {
  it("accepts username or email", () => {
    expect(parseLoginIdentifier("sara_mohammadi")).toEqual({
      kind: "username",
      value: "sara_mohammadi",
    });
    expect(parseLoginIdentifier("Sara.Mohammadi@Asameet.Test")).toEqual({
      kind: "email",
      value: "sara.mohammadi@asameet.test",
    });
    expect(parseLoginIdentifier("no")).toBeNull();
    expect(parseLoginIdentifier("bad@")).toBeNull();
  });

  it("requires passwords of at least 8 characters", () => {
    expect(isStrongPassword("short")).toBe(false);
    expect(isStrongPassword("AsaP0!Sara2026")).toBe(true);
  });
});

describe("provider interface", () => {
  it("enables password first and keeps Kavenegar optional", () => {
    expect(getPasswordProvider().method).toBe("password");
    expect(enabledAuthMethods()[0]).toBe("password");
    expect(getOtpProvider().id).toBe("kavenegar");
  });
});

describe("session gates", () => {
  it("treats login as public and meeting APIs as private", () => {
    expect(isPublicApiPath("/api/auth", "POST")).toBe(true);
    expect(isPublicApiPath("/api/meetings/meet-p0standup", "GET")).toBe(false);
    expect(isPublicApiPath("/api/ai", "GET")).toBe(false);
    expect(isProtectedPage("/meet/meet-p0standup")).toBe(true);
    expect(isProtectedPage("/")).toBe(false);
  });

  it("detects a session cookie", () => {
    expect(hasSessionCookie(null)).toBe(false);
    expect(hasSessionCookie("asameet_session=" + "a".repeat(64))).toBe(true);
  });
});
