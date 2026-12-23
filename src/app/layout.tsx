import type { Metadata, Viewport } from "next";
import "./fonts.css";
import "./globals.css";
import "./talk.css";
import "./pilot.css";
import "./tokens.css";
import "./asa-v2.css";
import { ClientProviders } from "@/components/shared/client-providers";

const bp = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL || "https://asatalk.vercel.app",
  ),
  title: "ورود به پایلوت آساتاک",
  description: "ورود دعوت‌نامه‌ای به پایلوت آساتاک و آسامیت با ایمیل.",
  applicationName: "Asatalk",
  manifest: `${bp}/asatalk.webmanifest`,
  icons: {
    icon: [
      { url: `${bp}/asatalk/icons/favicon.svg`, type: "image/svg+xml" },
      {
        url: `${bp}/asatalk/icons/favicon-32.png`,
        sizes: "32x32",
        type: "image/png",
      },
    ],
    apple: `${bp}/asatalk/icons/apple-touch-icon.png`,
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "آساتاک",
  },
  openGraph: {
    title: "آساتاک | Asatalk",
    description:
      "پیام‌رسان و تماس صوتی و تصویری خانوادهٔ آسا — سریع، شیشه‌ای، خودمانی.",
    images: [`${bp}/asatalk/og.png`],
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#060D14",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <body className="bg-background text-foreground min-h-screen antialiased">
        <ClientProviders>
          <div className="talk min-h-dvh">{children}</div>
        </ClientProviders>
      </body>
    </html>
  );
}
