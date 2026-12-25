/** Reproducible P0 test accounts. Passwords are for local/dev seed only. */
export interface SeedUser {
  username: string;
  email: string;
  password: string;
  displayName: string;
  role: "admin" | "teacher" | "host" | "user";
  locale: "fa" | "en";
  bio: string;
}

export interface SeedChat {
  key: string;
  type: "private" | "group" | "channel";
  name: string | null;
  memberUsernames: string[];
  messages: { from: string; content: string }[];
}

export interface SeedMeeting {
  title: string;
  link: string;
  type: "meeting" | "conference" | "class";
  hostUsername: string;
  participantUsernames: string[];
}

export const SEED_PASSWORD_NOTE =
  "All P0 seed accounts share a documented password so Sina can sign in immediately. Rotate after the first real deployment.";

export const SEED_USERS: SeedUser[] = [
  {
    username: "sina_admin",
    email: "sina.admin@asameet.test",
    password: "AsaP0!Admin2026",
    displayName: "سینا آقااحمدی",
    role: "admin",
    locale: "fa",
    bio: "مدیر بستر خانوادهٔ آسا",
  },
  {
    username: "sara_mohammadi",
    email: "sara.mohammadi@asameet.test",
    password: "AsaP0!Sara2026",
    displayName: "سارا محمدی",
    role: "host",
    locale: "fa",
    bio: "میزبان جلسات محصول",
  },
  {
    username: "ali_rezaei",
    email: "ali.rezaei@asameet.test",
    password: "AsaP0!Ali2026",
    displayName: "علی رضایی",
    role: "user",
    locale: "fa",
    bio: "عضو تیم مهندسی",
  },
  {
    username: "neda_karimi",
    email: "neda.karimi@asameet.test",
    password: "AsaP0!Neda2026",
    displayName: "ندا کریمی",
    role: "user",
    locale: "fa",
    bio: "طراح محصول",
  },
  {
    username: "hossein_teacher",
    email: "hossein.teacher@asameet.test",
    password: "AsaP0!Teach2026",
    displayName: "حسین حسینی",
    role: "teacher",
    locale: "fa",
    bio: "مدرس کلاس آنلاین",
  },
  {
    username: "mina_student",
    email: "mina.student@asameet.test",
    password: "AsaP0!Mina2026",
    displayName: "مینا احمدی",
    role: "user",
    locale: "fa",
    bio: "دانشجوی کلاس آزمایشی",
  },
  {
    username: "john_smith",
    email: "john.smith@asameet.test",
    password: "AsaP0!John2026",
    displayName: "John Smith",
    role: "user",
    locale: "en",
    bio: "English-speaking teammate",
  },
  {
    username: "mary_jones",
    email: "mary.jones@asameet.test",
    password: "AsaP0!Mary2026",
    displayName: "Mary Jones",
    role: "host",
    locale: "en",
    bio: "Meeting host for the English track",
  },
  {
    username: "reza_support",
    email: "reza.support@asameet.test",
    password: "AsaP0!Reza2026",
    displayName: "رضا پشتیبانی",
    role: "user",
    locale: "fa",
    bio: "پشتیبان کاربران آزمایشی",
  },
  {
    username: "leila_ops",
    email: "leila.ops@asameet.test",
    password: "AsaP0!Leila2026",
    displayName: "لیلا عملیات",
    role: "user",
    locale: "fa",
    bio: "هماهنگ‌کنندهٔ عملیات پایلوت",
  },
];

export const SEED_CHATS: SeedChat[] = [
  {
    key: "saved-admin",
    type: "private",
    name: null,
    memberUsernames: ["sina_admin"],
    messages: [{ from: "sina_admin", content: "پیام‌های ذخیره‌شدهٔ مدیر — یادداشت پایلوت P0" }],
  },
  {
    key: "sara-ali",
    type: "private",
    name: null,
    memberUsernames: ["sara_mohammadi", "ali_rezaei"],
    messages: [
      { from: "sara_mohammadi", content: "سلام علی، لینک جلسه را برایت فرستادم." },
      { from: "ali_rezaei", content: "رسید، بعد از ورود وارد اتاق می‌شوم." },
    ],
  },
  {
    key: "product-team",
    type: "group",
    name: "تیم محصول آسا",
    memberUsernames: ["sina_admin", "sara_mohammadi", "ali_rezaei", "neda_karimi", "john_smith"],
    messages: [
      { from: "sina_admin", content: "پایلوت P0 فقط با حساب واردشده کار می‌کند." },
      { from: "neda_karimi", content: "رابط تاریک/روشن تلگرام‌گونه آماده است." },
      { from: "john_smith", content: "I can join the standup after signing in." },
    ],
  },
  {
    key: "asa-news",
    type: "channel",
    name: "اخبار آسا",
    memberUsernames: ["sina_admin", "sara_mohammadi", "mary_jones", "leila_ops"],
    messages: [{ from: "sina_admin", content: "کانال اطلاع‌رسانی پایلوت P0" }],
  },
];

export const SEED_MEETINGS: SeedMeeting[] = [
  {
    title: "جلسهٔ روزانهٔ محصول",
    link: "meet-p0standup",
    type: "meeting",
    hostUsername: "sara_mohammadi",
    participantUsernames: ["sara_mohammadi", "ali_rezaei", "neda_karimi"],
  },
  {
    title: "English design review",
    link: "meet-p0design",
    type: "conference",
    hostUsername: "mary_jones",
    participantUsernames: ["mary_jones", "john_smith", "sina_admin"],
  },
  {
    title: "کلاس آزمایشی حسینی",
    link: "meet-p0class",
    type: "class",
    hostUsername: "hossein_teacher",
    participantUsernames: ["hossein_teacher", "mina_student"],
  },
];

export function formatSeedReport(): string {
  const lines = [
    "Asa P0 seed accounts",
    SEED_PASSWORD_NOTE,
    "",
    "Users:",
    ...SEED_USERS.map(
      (u) =>
        `- ${u.username} | ${u.email} | ${u.password} | ${u.displayName} | role=${u.role} | ${u.locale}`,
    ),
    "",
    "Chats:",
    ...SEED_CHATS.map((c) => `- ${c.key} (${c.type}) members=${c.memberUsernames.join(",")}`),
    "",
    "Meetings (login required at /meet/<link>):",
    ...SEED_MEETINGS.map((m) => `- ${m.link} | ${m.title} | host=${m.hostUsername}`),
  ];
  return lines.join("\n");
}
