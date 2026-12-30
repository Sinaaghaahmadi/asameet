import { connect as netConnect, type Socket } from "net";
import { connect as tlsConnect, type TLSSocket } from "tls";
import { ApiError } from "@/lib/server/api";

export type EmailDeliveryMode = "resend" | "smtp" | "preview";

export interface PilotAuthEmail {
  to: string;
  code: string;
  magicLink: string;
}

export interface EmailSendResult {
  mode: EmailDeliveryMode;
  latencyMs: number;
  previewOtp?: string;
  previewMagicLink?: string;
}

const SUBJECT_PREFIX = "کد ورود شما به پایلوت آساتاک: ";

export function isPreviewEmailMode(): boolean {
  return process.env.PILOT_EMAIL_MODE === "preview";
}

export function appOrigin(requestOrigin?: string | null): string {
  const configured =
    process.env.APP_ORIGIN?.trim() || process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  if (requestOrigin) return requestOrigin.replace(/\/$/, "");
  return "http://localhost:3000";
}

export function magicLinkUrl(token: string, origin: string): string {
  return `${origin.replace(/\/$/, "")}/api/auth/email/magic?token=${encodeURIComponent(token)}`;
}

export function pilotAuthEmailSubject(code: string): string {
  return `${SUBJECT_PREFIX}${code}`;
}

export function pilotAuthEmailText(code: string, magicLink: string): string {
  return [
    "سلام،",
    "",
    "برای ورود به پایلوت آساتاک / آسامیت یکی از این دو راه را استفاده کنید:",
    "",
    `کد یک‌بارمصرف ۶ رقمی: ${code}`,
    `ورود یک‌کلیکی: ${magicLink}`,
    "",
    "این کد و لینک تا ۱۰ دقیقه معتبر هستند.",
    "نیازی به رمز عبور نیست.",
    "",
    "اگر شما این درخواست را نفرستاده‌اید، این پیام را نادیده بگیرید.",
  ].join("\n");
}

export function pilotAuthEmailHtml(code: string, magicLink: string): string {
  const safeCode = escapeHtml(code);
  const safeLink = escapeHtml(magicLink);
  return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
  <body style="margin:0;padding:24px;background:#f4f7f6;font-family:Tahoma,Vazirmatn,sans-serif;color:#16302b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;padding:28px;">
      <tr>
        <td style="text-align:right;direction:rtl;">
          <h1 style="margin:0 0 12px;font-size:20px;">ورود به پایلوت آساتاک</h1>
          <p style="margin:0 0 16px;line-height:1.8;">برای ورود، کد ۶ رقمی را وارد کنید یا روی دکمهٔ ورود یک‌کلیکی بزنید. نیازی به رمز عبور نیست.</p>
          <p style="margin:0 0 8px;font-size:13px;color:#4b635e;">کد یک‌بارمصرف</p>
          <p style="margin:0 0 20px;font-size:32px;letter-spacing:8px;font-weight:700;direction:ltr;text-align:center;">${safeCode}</p>
          <p style="margin:0 0 20px;text-align:center;">
            <a href="${safeLink}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:700;">ورود با لینک یک‌کلیکی</a>
          </p>
          <p style="margin:0 0 8px;font-size:13px;line-height:1.8;word-break:break-all;direction:ltr;text-align:left;">${safeLink}</p>
          <p style="margin:16px 0 0;font-size:13px;line-height:1.8;color:#4b635e;">این کد و لینک تا ۱۰ دقیقه معتبر هستند. اگر شما این درخواست را نفرستاده‌اید، این پیام را نادیده بگیرید.</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function emailFrom(): string {
  return process.env.EMAIL_FROM?.trim() || "AsaTalk Pilot <noreply@asatalk.local>";
}

function smtpConfigured(): boolean {
  return Boolean(process.env.SMTP_URL?.trim() || process.env.SMTP_HOST?.trim());
}

export async function sendPilotAuthEmail(
  message: PilotAuthEmail,
): Promise<EmailSendResult> {
  const started = Date.now();
  const preview = isPreviewEmailMode();
  const subject = pilotAuthEmailSubject(message.code);
  const text = pilotAuthEmailText(message.code, message.magicLink);
  const html = pilotAuthEmailHtml(message.code, message.magicLink);

  try {
    if (process.env.RESEND_API_KEY?.trim()) {
      await sendViaResend({
        to: message.to,
        subject,
        text,
        html,
      });
      return withPreview(preview, message, {
        mode: "resend",
        latencyMs: Date.now() - started,
      });
    }
    if (smtpConfigured()) {
      await sendViaSmtp({
        to: message.to,
        subject,
        text,
        html,
      });
      return withPreview(preview, message, {
        mode: "smtp",
        latencyMs: Date.now() - started,
      });
    }
    if (preview) {
      return withPreview(true, message, {
        mode: "preview",
        latencyMs: Date.now() - started,
      });
    }
    throw new ApiError("delivery_unavailable", 503);
  } catch (error) {
    if (preview) {
      return withPreview(true, message, {
        mode: "preview",
        latencyMs: Date.now() - started,
      });
    }
    if (error instanceof ApiError) throw error;
    throw new ApiError("delivery_unavailable", 503);
  }
}

function withPreview(
  preview: boolean,
  message: PilotAuthEmail,
  result: EmailSendResult,
): EmailSendResult {
  if (!preview) return result;
  return {
    ...result,
    previewOtp: message.code,
    previewMagicLink: message.magicLink,
  };
}

async function sendViaResend(input: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) throw new ApiError("delivery_unavailable", 503);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: emailFrom(),
      to: [input.to],
      subject: input.subject,
      text: input.text,
      html: input.html,
    }),
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!response?.ok) throw new ApiError("delivery_unavailable", 503);
}

interface SmtpTarget {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  pass?: string;
}

function parseSmtpTarget(): SmtpTarget {
  const rawUrl = process.env.SMTP_URL?.trim();
  if (rawUrl) {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw new ApiError("delivery_unavailable", 503);
    }
    if (parsed.protocol !== "smtp:" && parsed.protocol !== "smtps:") {
      throw new ApiError("delivery_unavailable", 503);
    }
    const secure = parsed.protocol === "smtps:";
    return {
      host: parsed.hostname,
      port: parsed.port ? Number(parsed.port) : secure ? 465 : 587,
      secure,
      user: parsed.username ? decodeURIComponent(parsed.username) : undefined,
      pass: parsed.password ? decodeURIComponent(parsed.password) : undefined,
    };
  }
  const host = process.env.SMTP_HOST?.trim();
  if (!host) throw new ApiError("delivery_unavailable", 503);
  const secure =
    process.env.SMTP_SECURE === "1" || process.env.SMTP_PORT === "465";
  return {
    host,
    port: Number(process.env.SMTP_PORT || (secure ? 465 : 587)),
    secure,
    user: process.env.SMTP_USER?.trim() || undefined,
    pass: process.env.SMTP_PASS?.trim() || undefined,
  };
}

async function sendViaSmtp(input: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<void> {
  const target = parseSmtpTarget();
  const socket = await openSmtpSocket(target);
  try {
    await expectSmtp(socket, 220);
    await writeSmtp(socket, `EHLO asatalk-pilot`);
    let greeting = await readSmtp(socket);
    if (!target.secure && /STARTTLS/i.test(greeting)) {
      await writeSmtp(socket, "STARTTLS");
      await expectSmtp(socket, 220);
      const tlsSocket = await upgradeToTls(socket, target.host);
      await writeSmtp(tlsSocket, `EHLO asatalk-pilot`);
      greeting = await readSmtp(tlsSocket);
      await smtpAuthenticate(tlsSocket, target);
      await smtpDeliver(tlsSocket, input);
      tlsSocket.end();
      return;
    }
    await smtpAuthenticate(socket, target);
    await smtpDeliver(socket, input);
  } finally {
    socket.end();
  }
}

function openSmtpSocket(target: SmtpTarget): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const onError = () => reject(new ApiError("delivery_unavailable", 503));
    if (target.secure) {
      const socket = tlsConnect(
        { host: target.host, port: target.port, servername: target.host },
        () => resolve(socket),
      );
      socket.setTimeout(8000, () => {
        socket.destroy();
        onError();
      });
      socket.once("error", onError);
      return;
    }
    const socket = netConnect({ host: target.host, port: target.port }, () =>
      resolve(socket),
    );
    socket.setTimeout(8000, () => {
      socket.destroy();
      onError();
    });
    socket.once("error", onError);
  });
}

function upgradeToTls(socket: Socket, host: string): Promise<TLSSocket> {
  return new Promise((resolve, reject) => {
    const tlsSocket = tlsConnect({ socket, servername: host }, () =>
      resolve(tlsSocket),
    );
    tlsSocket.once("error", () =>
      reject(new ApiError("delivery_unavailable", 503)),
    );
  });
}

async function smtpAuthenticate(socket: Socket, target: SmtpTarget): Promise<void> {
  if (!target.user || !target.pass) return;
  await writeSmtp(socket, "AUTH LOGIN");
  await expectSmtp(socket, 334);
  await writeSmtp(socket, Buffer.from(target.user).toString("base64"));
  await expectSmtp(socket, 334);
  await writeSmtp(socket, Buffer.from(target.pass).toString("base64"));
  await expectSmtp(socket, 235);
}

async function smtpDeliver(
  socket: Socket,
  input: { to: string; subject: string; text: string; html: string },
): Promise<void> {
  const from = emailFrom();
  const fromAddress = extractAddress(from);
  await writeSmtp(socket, `MAIL FROM:<${fromAddress}>`);
  await expectSmtp(socket, 250);
  await writeSmtp(socket, `RCPT TO:<${input.to}>`);
  await expectSmtp(socket, 250);
  await writeSmtp(socket, "DATA");
  await expectSmtp(socket, 354);
  const payload = [
    `From: ${from}`,
    `To: ${input.to}`,
    `Subject: ${encodeSubject(input.subject)}`,
    "MIME-Version: 1.0",
    'Content-Type: multipart/alternative; boundary="asatalk-pilot"',
    "",
    "--asatalk-pilot",
    'Content-Type: text/plain; charset="utf-8"',
    "",
    input.text,
    "--asatalk-pilot",
    'Content-Type: text/html; charset="utf-8"',
    "",
    input.html,
    "--asatalk-pilot--",
    ".",
  ].join("\r\n");
  socket.write(`${payload}\r\n`);
  await expectSmtp(socket, 250);
  await writeSmtp(socket, "QUIT");
}

function extractAddress(from: string): string {
  const match = from.match(/<([^>]+)>/);
  return (match?.[1] ?? from).trim();
}

function encodeSubject(subject: string): string {
  return `=?UTF-8?B?${Buffer.from(subject, "utf8").toString("base64")}?=`;
}

function writeSmtp(socket: Socket, line: string): Promise<void> {
  return new Promise((resolve, reject) => {
    socket.write(`${line}\r\n`, (error) => {
      if (error) reject(new ApiError("delivery_unavailable", 503));
      else resolve();
    });
  });
}

function readSmtp(socket: Socket): Promise<string> {
  return new Promise((resolve, reject) => {
    let buffer = "";
    const onData = (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      if (/\r?\n$/.test(buffer) && /(?:^|\n)\d{3} /.test(buffer)) {
        cleanup();
        resolve(buffer);
      }
    };
    const onError = () => {
      cleanup();
      reject(new ApiError("delivery_unavailable", 503));
    };
    const cleanup = () => {
      socket.off("data", onData);
      socket.off("error", onError);
    };
    socket.on("data", onData);
    socket.once("error", onError);
  });
}

async function expectSmtp(socket: Socket, code: number): Promise<string> {
  const response = await readSmtp(socket);
  if (!response.startsWith(String(code))) {
    throw new ApiError("delivery_unavailable", 503);
  }
  return response;
}
