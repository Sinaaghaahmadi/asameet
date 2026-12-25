<div align="center">
  <img src="apps/asameet/public/logo.png" width="96" alt="Asameet logo" />

  # خانوادهٔ آسا | Asa

  **آسامیت + آساتاک** روی یک مونوریپوی Turborepo و یک اسکیمای مشترک Supabase Postgres.

</div>

---

## ساختار

```
apps/asameet     جلسات، کلاس، مدیریت، صفحهٔ معرفی، اتاق /meet/[link]
apps/asatalk     پیام‌رسان و تماس تلگرام‌گونه
packages/ui      کیت رابط راست‌به‌چپ، تاریک/روشن، الهام‌گرفته از تلگرام
packages/auth    ورود نام کاربری/ایمیل + رمز؛ رابط آماده برای کاوه‌نگار
packages/db      RPC مشترک، مهاجرت‌ها، seed
```

## ورود

فقط کاربران واردشده. اتاق `/meet/[link]` و همهٔ APIهای داده بدون نشست `401` می‌دهند. مهمان نمی‌تواند وارد جلسه شود.

روش P0: **نام کاربری یا ایمیل + رمز عبور**. پیامک کاوه‌نگار بعداً از همان رابط provider وصل می‌شود.

## اجرای محلی

```bash
cp .env.example apps/asameet/.env.local
cp .env.example apps/asatalk/.env.local
# ASA_SUPABASE_URL و ASA_SUPABASE_ANON_KEY را از پروژهٔ رایگان Supabase بگذارید
npm install
npm run seed          # نیاز به DATABASE_URL
npm run dev:asameet   # http://localhost:3000
npm run dev:asatalk   # http://localhost:3001
```

حساب‌های آزمایشی: [docs/P0_TEST_USERS.md](docs/P0_TEST_USERS.md)

## زیرساخت رایگان

Supabase Free Tier · LiveKit Cloud Free Tier · Supabase Storage یا Cloudflare R2 رایگان · Vercel Hobby.

پروژهٔ فعلی Vercel آسامیت از ریشهٔ مخزن ساخته می‌شود؛ اسکریپت `scripts/hoist-asameet-output.mjs` خروجی `apps/asameet/.next` را به ریشه منتقل می‌کند. در صورت تمایل می‌توان Root Directory را روی `apps/asameet` گذاشت. آساتاک پروژهٔ جدا با Root Directory برابر `apps/asatalk` است.

متغیرها در [`.env.example`](.env.example) آمده‌اند. هیچ کلید پولی لازم نیست.

## کیفیت

```bash
npm run typecheck
npm run lint
npm run test
npm run build
```
