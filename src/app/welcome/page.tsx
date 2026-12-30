import Link from "next/link";
import { ArrowLeft, CheckCheck, LockKeyhole, MessageCircle, Video } from "lucide-react";

export const metadata = {
  title: "آساتاک | فضای گفت‌وگوی تیم",
  description: "ورود اعضای دعوت‌شده به نسخهٔ آزمایشی آساتاک",
};

function ConversationPreview() {
  return (
    <figure className="relative isolate overflow-hidden rounded-[2rem] bg-[#073d3c] px-4 py-8 text-white sm:px-10 sm:py-12">
      <div aria-hidden="true" className="absolute -left-20 -top-20 -z-10 size-96 rounded-full bg-teal-400/25 blur-3xl" />
      <div aria-hidden="true" className="absolute -bottom-28 -right-24 -z-10 size-80 rounded-full border border-teal-100/20 shadow-[0_0_0_40px_#99f6e40a,0_0_0_80px_#99f6e40a,0_0_0_120px_#99f6e40a]" />
      <figcaption className="mb-6 text-center text-sm text-teal-100">نمونهٔ گفت‌وگو در آساتاک</figcaption>
      <div className="mx-auto max-w-sm overflow-hidden rounded-3xl bg-[#eff7f5] text-sm leading-7 text-slate-900 shadow-2xl">
        <div className="flex items-center gap-3 border-b border-teal-950/5 bg-white px-5 py-4">
          <span className="grid size-11 place-items-center rounded-full bg-teal-100 text-lg font-bold text-teal-900">ر</span>
          <strong className="text-base">رها محمدی</strong>
        </div>
        <div className="flex flex-col gap-4 p-4 sm:p-6">
          <div className="max-w-[90%] self-end rounded-2xl rounded-bl-sm bg-white px-4 py-2 shadow-sm">
            طرح صفحهٔ ورود رو دیدی؟
          </div>
          <div className="max-w-[90%] self-start rounded-2xl rounded-br-sm bg-[var(--asameet-dark)] px-4 py-2 text-white">
            آره، با هم مرورش کنیم؟
            <CheckCheck aria-hidden="true" size={16} className="ms-auto text-teal-100" />
          </div>
          <div className="flex items-center gap-3 self-end rounded-2xl rounded-bl-sm bg-white px-4 py-3 shadow-sm">
            <Video aria-hidden="true" className="text-teal-700" />
            <div>
              <strong>تماس تصویری</strong>
              <p className="text-xs text-slate-600">۸ دقیقه و ۲۳ ثانیه</p>
            </div>
          </div>
          <div className="max-w-[90%] self-start rounded-2xl rounded-br-sm bg-[var(--asameet-dark)] px-4 py-2 text-white">
            نسخهٔ موبایل رو هم امروز می‌فرستم.
            <CheckCheck aria-hidden="true" size={16} className="ms-auto text-teal-100" />
          </div>
        </div>
      </div>
    </figure>
  );
}

export default function WelcomePage() {
  return (
    <main dir="rtl" className="h-dvh overflow-y-auto bg-[#f7faf8] text-[#103c3b]">
      <div className="mx-auto flex min-h-full max-w-6xl flex-col px-5 sm:px-10">
        <header className="flex items-center justify-between border-b border-teal-900/10 py-6">
          <div className="flex items-center gap-2 text-2xl font-black">
            <MessageCircle aria-hidden="true" className="text-teal-700" strokeWidth={2.6} size={30} />
            آساتاک
          </div>
          <span className="text-sm text-teal-800">نسخهٔ آزمایشی</span>
        </header>
        <section className="grid flex-1 items-center gap-10 py-10 md:grid-cols-2 md:gap-12 lg:gap-20 lg:py-16">
          <div>
            <h1 className="text-4xl font-black leading-[1.55] sm:text-5xl lg:text-6xl">
              گفت‌وگوی تیم،<br />
              <span className="text-[var(--asameet-dark)]">از پیام تا تماس</span>
            </h1>
            <p className="mt-5 max-w-md text-base leading-8 text-slate-700 sm:text-lg sm:leading-9">
              در گروه تیم هماهنگ کنید، به همکارتان پیام بدهید و هر وقت لازم شد، از همان گفت‌وگو تماس صوتی یا تصویری بگیرید.
            </p>
            <Link href="/" prefetch={false} className="mt-8 inline-flex min-h-14 w-full items-center justify-center gap-6 rounded-2xl bg-[var(--asameet-dark)] px-7 font-bold text-white transition-colors hover:bg-teal-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-800 sm:w-auto">
              ورود به آساتاک
              <ArrowLeft aria-hidden="true" size={21} />
            </Link>
            <p className="mt-4 flex items-center gap-2 text-sm leading-7 text-slate-600">
              <LockKeyhole aria-hidden="true" size={16} className="shrink-0" />
              این دوره برای ۱۰ عضو دعوت‌شدهٔ تیم است.
            </p>
          </div>
          <ConversationPreview />
        </section>
        <footer className="border-t border-teal-900/10 py-6 text-sm leading-7 text-slate-600">
          برای دریافت دعوت‌نامه یا رفع مشکل ورود، با مدیر تیمتان تماس بگیرید.
        </footer>
      </div>
    </main>
  );
}
