/**
 * Idempotent P0 seed. Requires DATABASE_URL (Supabase Postgres connection
 * string from the free-tier project). Prints the complete account list.
 *
 *   DATABASE_URL=postgres://... npm run seed
 */
import pg from "pg";
import {
  SEED_CHATS,
  SEED_MEETINGS,
  SEED_USERS,
  formatSeedReport,
} from "./src/seed-data";

async function main() {
  const databaseUrl = process.env.DATABASE_URL || process.env.ASA_DATABASE_URL;
  console.log(formatSeedReport());
  if (process.env.ASA_ALLOW_SEED !== "1") {
    console.error(
      "\nRefusing to write seed accounts. Set ASA_ALLOW_SEED=1 for a local or disposable database only.",
    );
    process.exitCode = 1;
    return;
  }
  if (!databaseUrl) {
    console.error(
      "\nDATABASE_URL is not set. The account list above is the source of truth; set DATABASE_URL to write it into Postgres.",
    );
    process.exitCode = 1;
    return;
  }

  const local = /localhost|127\.0\.0\.1/.test(databaseUrl);
  const client = new pg.Client({
    connectionString: databaseUrl,
    ssl: local
      ? undefined
      : { rejectUnauthorized: process.env.ASA_DB_SSL_INSECURE !== "1" },
  });
  await client.connect();
  try {
    await client.query("begin");
    const ids = new Map<string, string>();

    for (const user of SEED_USERS) {
      const inserted = await client.query<{ id: string }>(
        `insert into app.users (username, email, display_name, password_hash, role, bio)
         values ($1, $2, $3, extensions.crypt($4, extensions.gen_salt('bf', 10)), $5, $6)
         on conflict (username) do nothing
         returning id`,
        [user.username, user.email, user.displayName, user.password, user.role, user.bio],
      );
      const existing =
        inserted.rows[0] ??
        (
          await client.query<{ id: string }>("select id from app.users where username = $1", [
            user.username,
          ])
        ).rows[0];
      if (!existing) throw new Error(`seed user ${user.username} was not created`);
      ids.set(user.username, existing.id);
    }

    for (const chat of SEED_CHATS) {
      const memberIds = chat.memberUsernames.map((name) => {
        const id = ids.get(name);
        if (!id) throw new Error(`missing seed user ${name}`);
        return id;
      });
      const creator = memberIds[0];
      let chatId: string | undefined;

      if (chat.type === "private" && memberIds.length === 2) {
        const key = [...memberIds].sort().join("_");
        const existing = await client.query<{ id: string }>(
          "select id from app.chats where private_key = $1",
          [key],
        );
        chatId = existing.rows[0]?.id;
        if (!chatId) {
          const inserted = await client.query<{ id: string }>(
            `insert into app.chats (type, name, created_by, private_key)
             values ('private', null, $1, $2) returning id`,
            [creator, key],
          );
          chatId = inserted.rows[0].id;
        }
      } else if (chat.type === "private" && memberIds.length === 1) {
        const existing = await client.query<{ id: string }>(
          `select c.id from app.chats c
           join app.chat_members m on m.chat_id = c.id
           where c.type = 'private' and c.created_by = $1
             and (select count(*) from app.chat_members x where x.chat_id = c.id) = 1`,
          [creator],
        );
        chatId = existing.rows[0]?.id;
        if (!chatId) {
          const inserted = await client.query<{ id: string }>(
            `insert into app.chats (type, name, created_by) values ('private', null, $1) returning id`,
            [creator],
          );
          chatId = inserted.rows[0].id;
        }
      } else {
        const existing = await client.query<{ id: string }>(
          "select id from app.chats where type = $1 and name = $2 limit 1",
          [chat.type, chat.name],
        );
        chatId = existing.rows[0]?.id;
        if (!chatId) {
          const inserted = await client.query<{ id: string }>(
            `insert into app.chats (type, name, created_by) values ($1, $2, $3) returning id`,
            [chat.type, chat.name, creator],
          );
          chatId = inserted.rows[0].id;
        }
      }

      for (const memberId of memberIds) {
        await client.query(
          `insert into app.chat_members (chat_id, user_id) values ($1, $2)
           on conflict do nothing`,
          [chatId, memberId],
        );
      }

      const count = await client.query<{ n: string }>(
        "select count(*)::text as n from app.messages where chat_id = $1",
        [chatId],
      );
      if (count.rows[0].n === "0") {
        for (const message of chat.messages) {
          const sender = ids.get(message.from);
          if (!sender) throw new Error(`missing sender ${message.from}`);
          await client.query(
            `insert into app.messages (chat_id, sender_id, content, type)
             values ($1, $2, $3, 'text')`,
            [chatId, sender, message.content],
          );
        }
      }
    }

    for (const meeting of SEED_MEETINGS) {
      const hostId = ids.get(meeting.hostUsername);
      if (!hostId) throw new Error(`missing host ${meeting.hostUsername}`);
      const upserted = await client.query<{ id: string }>(
        `insert into app.meetings (title, type, link, host_id, max_participants, status)
         values ($1, $2, $3, $4, 100, 'scheduled')
         on conflict (link) do update set title = excluded.title, host_id = excluded.host_id
         returning id`,
        [meeting.title, meeting.type, meeting.link, hostId],
      );
      const meetingId = upserted.rows[0].id;
      for (const username of meeting.participantUsernames) {
        const userId = ids.get(username);
        if (!userId) throw new Error(`missing participant ${username}`);
        await client.query(
          `insert into app.meeting_participants (meeting_id, user_id) values ($1, $2)
           on conflict do nothing`,
          [meetingId, userId],
        );
      }
    }

    await client.query("commit");
    console.log("\nSeed applied to Postgres.");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
