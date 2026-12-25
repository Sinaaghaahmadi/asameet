import { describe, expect, it } from "vitest";
import { parseLoginIdentifier, isStrongPassword, clientIpFromHeaders } from "./identifiers";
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

  it("ignores spoofable forwarding headers unless a proxy is trusted", () => {
    const headers = new Headers({ "x-forwarded-for": "203.0.113.9" });
    const previousVercel = process.env.VERCEL;
    const previousTrust = process.env.ASA_TRUST_PROXY;
    delete process.env.VERCEL;
    delete process.env.ASA_TRUST_PROXY;
    expect(clientIpFromHeaders(headers)).toBe("direct");
    process.env.ASA_TRUST_PROXY = "1";
    expect(clientIpFromHeaders(headers)).toBe("203.0.113.9");
    if (previousVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previousVercel;
    if (previousTrust === undefined) delete process.env.ASA_TRUST_PROXY;
    else process.env.ASA_TRUST_PROXY = previousTrust;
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
