import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { TalkApp } from "@/components/asatalk/talk-app";
import { LandingPage } from "@/components/landing/landing-page";
import { SESSION_COOKIE } from "@/lib/server/api";

const TITLE_FA = "آسا | آساتاک و آسامیت — گفتگو ادامه دارد";
const DESC_FA =
  "هیچ تصمیمی بعد از جلسه گم نمی‌شود. گفتگو در آساتاک شروع می‌شود، در آسامیت به جلسه می‌رسد و خلاصهٔ جلسه با تصمیم‌ها و کار هر نفر به همان گفتگو برمی‌گردد.";
const TITLE_EN = "Asa | AsaTalk and AsaMeet — The conversation continues";
const DESC_EN =
  "No decision gets lost after a meeting. A conversation starts in AsaTalk, becomes a meeting in AsaMeet, and the summary returns to the same thread with the decisions and who does what.";

export const metadata: Metadata = {
  title: TITLE_FA,
  description: DESC_FA,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "Asa",
    locale: "fa_IR",
    alternateLocale: ["en_US"],
    title: `${TITLE_FA} · ${TITLE_EN}`,
    description: `${DESC_FA} — ${DESC_EN}`,
    images: [
      {
        url: "/brand/asa-v4-og.png",
        width: 1200,
        height: 630,
        alt: "آسا — گفتگو ادامه دارد · Asa — The conversation continues",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE_FA,
    description: DESC_FA,
    images: ["/brand/asa-v4-og.png"],
  },
};

/**
 * Public entry. Signed-out visitors see the v4 landing page; a browser that
 * holds a session cookie goes straight into the app (which falls back to the
 * sign-in screen if the session has expired). `/?landing=1` always shows the
 * landing page, e.g. for reviewing it while signed in.
 */
export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, jar] = await Promise.all([searchParams, cookies()]);
  const hasSession = Boolean(jar.get(SESSION_COOKIE)?.value);
  const forceLanding = params.landing === "1";

  if (hasSession && !forceLanding) {
    return (
      <Suspense fallback={null}>
        <TalkApp entry="talk" />
      </Suspense>
    );
  }

  return <LandingPage signedIn={hasSession} />;
}
