import type { Metadata, Viewport } from "next";
import "./fonts.css";
import "./globals.css";
import "./talk.css";
import "./pilot.css";
import "./tokens.css";
import "./asa-v2.css";
import "./asa-v4.css";
import { ClientProviders } from "@/components/shared/client-providers";

const bp = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL || "https://asameet.vercel.app",
  ),
  title: "آسا | آساتاک و آسامیت — گفتگو ادامه دارد",
  description:
    "ایده در آساتاک شروع می‌شود، در آسامیت به جلسه می‌رسد و نتیجه‌اش برمی‌گردد.",
  applicationName: "Asa",
  manifest: `${bp}/asatalk.webmanifest`,
  icons: {
    icon: [
      { url: `${bp}/brand/asa-v4-mark.svg`, type: "image/svg+xml" },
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
    statusBarStyle: "default",
    title: "آسا",
  },
  openGraph: {
    title: "آسا | آساتاک و آسامیت",
    description: "گفتگو ادامه دارد — The conversation continues.",
    images: [`${bp}/asatalk/og.png`],
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#F7EFE6",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <body className="asa4-body min-h-screen antialiased">
        <ClientProviders>
          <div className="asa4-app min-h-dvh">{children}</div>
        </ClientProviders>
      </body>
    </html>
  );
}
