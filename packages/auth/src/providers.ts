/**
 * Auth provider interface. P0 ships username/email + password.
 * Kavenegar SMS OTP implements the same contract later without rewriting
 * session cookies, meeting gates, or the login UI shell.
 */

export type AuthMethod = "password" | "otp";

export interface PasswordCredentials {
  identifier: string;
  password: string;
}

export interface OtpChallenge {
  identifier: string;
  kind: "phone" | "email";
}

export interface OtpVerification {
  identifier: string;
  code: string;
}

export interface AuthProvider {
  readonly method: AuthMethod;
  readonly id: string;
}

export interface PasswordAuthProvider extends AuthProvider {
  readonly method: "password";
  supports(identifier: string): boolean;
}

export interface OtpDeliveryProvider extends AuthProvider {
  readonly method: "otp";
  send(challenge: OtpChallenge, code: string): Promise<void>;
}

export class UsernameEmailPasswordProvider implements PasswordAuthProvider {
  readonly method = "password" as const;
  readonly id = "password";

  supports(identifier: string): boolean {
    const value = identifier.trim();
    return value.length >= 3;
  }
}

/**
 * Future Kavenegar adapter. P0 keeps it disabled unless KAVENEGAR_API_KEY is
 * set; password auth remains the only enabled sign-in path.
 */
export class KavenegarOtpProvider implements OtpDeliveryProvider {
  readonly method = "otp" as const;
  readonly id = "kavenegar";

  constructor(
    private readonly apiKey = process.env.KAVENEGAR_API_KEY ?? "",
    private readonly sender = process.env.KAVENEGAR_SENDER ?? "",
  ) {}

  get enabled(): boolean {
    return Boolean(this.apiKey);
  }

  async send(challenge: OtpChallenge, code: string): Promise<void> {
    if (!this.enabled) {
      throw new Error("otp_unavailable");
    }
    if (challenge.kind !== "phone") {
      throw new Error("otp_unavailable");
    }
    const url = new URL(`https://api.kavenegar.com/v1/${this.apiKey}/sms/send.json`);
    url.searchParams.set("receptor", challenge.identifier);
    url.searchParams.set("message", `کد ورود آسا: ${code}`);
    if (this.sender) url.searchParams.set("sender", this.sender);
    const res = await fetch(url, { method: "GET", cache: "no-store" });
    if (!res.ok) throw new Error("delivery_unavailable");
  }
}

export function getPasswordProvider(): PasswordAuthProvider {
  return new UsernameEmailPasswordProvider();
}

export function getOtpProvider(): KavenegarOtpProvider {
  return new KavenegarOtpProvider();
}

export function enabledAuthMethods(): AuthMethod[] {
  const methods: AuthMethod[] = ["password"];
  if (getOtpProvider().enabled) methods.push("otp");
  return methods;
}
