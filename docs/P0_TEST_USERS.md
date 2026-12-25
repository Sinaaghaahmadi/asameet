# حساب‌ها و دادهٔ آزمایشی P0

رمزها فقط برای پایلوت و محیط آزمایشی هستند. seed فقط با `ASA_ALLOW_SEED=1` روی پایگاه محلی یا یک‌بارمصرف نوشته می‌شود و رمز یا نقش حساب موجود را بازنویسی نمی‌کند.

ورود با **نام کاربری یا ایمیل** + رمز. مهمان نمی‌تواند وارد `/meet/[link]` شود.

## کاربران

| نام کاربری | ایمیل | رمز | نام نمایشی | نقش | زبان |
|---|---|---|---|---|---|
| `sina_admin` | `sina.admin@asameet.test` | `AsaP0!Admin2026` | سینا آقااحمدی | admin | fa |
| `sara_mohammadi` | `sara.mohammadi@asameet.test` | `AsaP0!Sara2026` | سارا محمدی | host | fa |
| `ali_rezaei` | `ali.rezaei@asameet.test` | `AsaP0!Ali2026` | علی رضایی | user | fa |
| `neda_karimi` | `neda.karimi@asameet.test` | `AsaP0!Neda2026` | ندا کریمی | user | fa |
| `hossein_teacher` | `hossein.teacher@asameet.test` | `AsaP0!Teach2026` | حسین حسینی | teacher | fa |
| `mina_student` | `mina.student@asameet.test` | `AsaP0!Mina2026` | مینا احمدی | user | fa |
| `john_smith` | `john.smith@asameet.test` | `AsaP0!John2026` | John Smith | user | en |
| `mary_jones` | `mary.jones@asameet.test` | `AsaP0!Mary2026` | Mary Jones | host | en |
| `reza_support` | `reza.support@asameet.test` | `AsaP0!Reza2026` | رضا پشتیبانی | user | fa |
| `leila_ops` | `leila.ops@asameet.test` | `AsaP0!Leila2026` | لیلا عملیات | user | fa |

## گفت‌وگوها

| کلید | نوع | اعضا |
|---|---|---|
| saved-admin | private | sina_admin |
| sara-ali | private | sara_mohammadi, ali_rezaei |
| product-team | group «تیم محصول آسا» | sina_admin, sara_mohammadi, ali_rezaei, neda_karimi, john_smith |
| asa-news | channel «اخبار آسا» | sina_admin, sara_mohammadi, mary_jones, leila_ops |

## جلسات (ورود الزامی)

| لینک | عنوان | میزبان | شرکت‌کنندگان |
|---|---|---|---|
| `/meet/meet-p0standup` | جلسهٔ روزانهٔ محصول | sara_mohammadi | sara_mohammadi, ali_rezaei, neda_karimi |
| `/meet/meet-p0design` | English design review | mary_jones | mary_jones, john_smith, sina_admin |
| `/meet/meet-p0class` | کلاس آزمایشی حسینی | hossein_teacher | hossein_teacher, mina_student |

اجرای seed:

```bash
ASA_ALLOW_SEED=1 DATABASE_URL=postgres://... npm run seed
```
