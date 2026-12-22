import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

let t: TestDb;
let alice: string; // recipient
let bob: string; // another user
let mallory: string; // attacker

beforeAll(async () => {
  t = await createTestDb();
  alice = await t.createUser("alice", "Alice");
  bob = await t.createUser("bob", "Bob");
  mallory = await t.createUser("mallory", "Mallory");
}, 60_000);

const errorOf = async (p: Promise<unknown>) => {
  try {
    await p;
    return null;
  } catch (e) {
    return (e as Error).message;
  }
};

describe("profiles", () => {
  it("creates a profile from sign-up metadata", async () => {
    const res = await t.db.query<{ username: string; display_name: string }>(
      `select username, display_name from public.profiles where id = $1`,
      [alice],
    );
    expect(res.rows[0]).toEqual({ username: "alice", display_name: "Alice" });
  });

  it("falls back to a generated username when the requested one is taken or reserved", async () => {
    const dupe = await t.createUser("alice");
    const reserved = await t.createUser("admin");
    const rows = await t.db.query<{ id: string; username: string }>(
      `select id, username from public.profiles where id in ($1, $2)`,
      [dupe, reserved],
    );
    for (const row of rows.rows) expect(row.username).toMatch(/^user_[0-9a-f]{12}$/);
  });

  it("is publicly readable by anonymous visitors", async () => {
    const rows = await t.as("anon", null, (db) =>
      db.query(`select username, display_name, bio from public.profiles where username = 'alice'`),
    );
    expect(rows.rows).toHaveLength(1);
  });

  it("lets users update their own profile", async () => {
    await t.as("authenticated", alice, (db) =>
      db.query(`update public.profiles set bio = 'hello' where id = $1`, [alice]),
    );
    const res = await t.db.query<{ bio: string }>(`select bio from public.profiles where id = $1`, [alice]);
    expect(res.rows[0].bio).toBe("hello");
  });

  it("silently ignores updates to someone else's profile", async () => {
    const res = await t.as("authenticated", mallory, (db) =>
      db.query(`update public.profiles set bio = 'pwned' where id = $1`, [alice]),
    );
    expect(res.affectedRows).toBe(0);
    const check = await t.db.query<{ bio: string }>(`select bio from public.profiles where id = $1`, [alice]);
    expect(check.rows[0].bio).toBe("hello");
  });

  it("blocks anonymous visitors from updating profiles", async () => {
    const err = await errorOf(
      t.as("anon", null, (db) => db.query(`update public.profiles set bio = 'x' where id = $1`, [alice])),
    );
    expect(err).toMatch(/permission denied/);
  });

  it("does not let users change protected columns", async () => {
    const err = await errorOf(
      t.as("authenticated", alice, (db) =>
        db.query(`update public.profiles set created_at = now() - interval '1 year' where id = $1`, [alice]),
      ),
    );
    expect(err).toMatch(/permission denied/);
  });

  it("enforces username format and reserved names", async () => {
    const bad = await errorOf(
      t.as("authenticated", alice, (db) =>
        db.query(`update public.profiles set username = 'Bad Name!' where id = $1`, [alice]),
      ),
    );
    expect(bad).toMatch(/profiles_username_format/);
    const reserved = await errorOf(
      t.as("authenticated", alice, (db) =>
        db.query(`update public.profiles set username = 'settings' where id = $1`, [alice]),
      ),
    );
    expect(reserved).toMatch(/profiles_username_not_reserved/);
  });

  it("only accepts avatar URLs inside the owner's storage folder", async () => {
    const foreign = await errorOf(
      t.as("authenticated", alice, (db) =>
        db.query(`update public.profiles set avatar_url = 'https://evil.example/tracker.png' where id = $1`, [alice]),
      ),
    );
    expect(foreign).toMatch(/profiles_avatar_url_owned/);

    const someoneElsesFolder = await errorOf(
      t.as("authenticated", alice, (db) =>
        db.query(
          `update public.profiles set avatar_url = $2 where id = $1`,
          [alice, `https://x.supabase.co/storage/v1/object/public/avatars/${bob}/a.png`],
        ),
      ),
    );
    expect(someoneElsesFolder).toMatch(/profiles_avatar_url_owned/);

    await t.as("authenticated", alice, (db) =>
      db.query(`update public.profiles set avatar_url = $2 where id = $1`, [
        alice,
        `https://x.supabase.co/storage/v1/object/public/avatars/${alice}/a.png`,
      ]),
    );
  });
});

describe("messages", () => {
  let anonMessage: string;
  let identifiedMessage: string;

  beforeAll(async () => {
    anonMessage = (await t.submit({ recipientId: alice, content: "Anonymous hello" }))!;
    identifiedMessage = (await t.submit({
      recipientId: alice,
      content: "Hi from Bob",
      mode: "identified",
      senderId: bob,
      ipHash: "bob-ip",
    }))!;
  });

  it("stores anonymous messages without any sender account", async () => {
    const res = await t.db.query<{ sender_id: string | null; sender_mode: string }>(
      `select sender_id, sender_mode from public.messages where id = $1`,
      [anonMessage],
    );
    expect(res.rows[0]).toEqual({ sender_id: null, sender_mode: "anonymous" });
  });

  it("lets recipients read their own inbox", async () => {
    const res = await t.as("authenticated", alice, (db) =>
      db.query(`select id from public.messages order by created_at`),
    );
    expect(res.rows.map((r: unknown) => (r as { id: string }).id)).toEqual(
      expect.arrayContaining([anonMessage, identifiedMessage]),
    );
  });

  it("hides other users' inboxes from authenticated users", async () => {
    const res = await t.as("authenticated", mallory, (db) => db.query(`select id from public.messages`));
    expect(res.rows).toHaveLength(0);
  });

  it("does not show identified senders the messages they sent", async () => {
    const res = await t.as("authenticated", bob, (db) => db.query(`select id from public.messages`));
    expect(res.rows).toHaveLength(0);
  });

  it("denies anonymous visitors any access to inboxes", async () => {
    const err = await errorOf(t.as("anon", null, (db) => db.query(`select * from public.messages`)));
    expect(err).toMatch(/permission denied/);
  });

  it("denies direct inserts from anonymous visitors", async () => {
    const err = await errorOf(
      t.as("anon", null, (db) =>
        db.query(`insert into public.messages (recipient_id, content, sender_mode) values ($1, 'x', 'anonymous')`, [
          alice,
        ]),
      ),
    );
    expect(err).toMatch(/permission denied/);
  });

  it("denies direct inserts from authenticated users (even forging a sender)", async () => {
    const err = await errorOf(
      t.as("authenticated", mallory, (db) =>
        db.query(
          `insert into public.messages (recipient_id, sender_id, content, sender_mode) values ($1, $2, 'x', 'identified')`,
          [alice, bob],
        ),
      ),
    );
    expect(err).toMatch(/permission denied/);
  });

  it("prevents clients from calling submit_message directly", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      const err = await errorOf(
        t.as(role, role === "anon" ? null : mallory, (db) =>
          db.query(`select public.submit_message($1, 'x', 'anonymous', null, null, 'h', '{}')`, [alice]),
        ),
      );
      expect(err).toMatch(/permission denied/);
    }
  });

  it("lets only the recipient mark messages read", async () => {
    const attack = await t.as("authenticated", mallory, (db) =>
      db.query(`update public.messages set is_read = true where id = $1`, [anonMessage]),
    );
    expect(attack.affectedRows).toBe(0);

    const ok = await t.as("authenticated", alice, (db) =>
      db.query(`update public.messages set is_read = true where id = $1`, [anonMessage]),
    );
    expect(ok.affectedRows).toBe(1);
  });

  it("clears the matching notification when a message is read", async () => {
    const res = await t.db.query<{ is_read: boolean }>(
      `select is_read from public.notifications where message_id = $1`,
      [anonMessage],
    );
    expect(res.rows[0].is_read).toBe(true);
  });

  it("does not let recipients rewrite message content or sender", async () => {
    const content = await errorOf(
      t.as("authenticated", alice, (db) =>
        db.query(`update public.messages set content = 'edited' where id = $1`, [anonMessage]),
      ),
    );
    expect(content).toMatch(/permission denied/);
    const sender = await errorOf(
      t.as("authenticated", alice, (db) =>
        db.query(`update public.messages set sender_id = $2 where id = $1`, [anonMessage, bob]),
      ),
    );
    expect(sender).toMatch(/permission denied/);
  });

  it("lets only the recipient delete messages", async () => {
    const victim = (await t.submit({ recipientId: alice, content: "to delete" }))!;
    const attack = await t.as("authenticated", mallory, (db) =>
      db.query(`delete from public.messages where id = $1`, [victim]),
    );
    expect(attack.affectedRows).toBe(0);
    const ok = await t.as("authenticated", alice, (db) =>
      db.query(`delete from public.messages where id = $1`, [victim]),
    );
    expect(ok.affectedRows).toBe(1);
  });
});

describe("submit_message rules", () => {
  it("rejects identified messages without a sender and anonymous messages with one", async () => {
    expect(await errorOf(t.submit({ recipientId: alice, content: "x", mode: "identified" }))).toMatch(
      /sender_required/,
    );
    expect(await errorOf(t.submit({ recipientId: alice, content: "x", senderId: bob }))).toMatch(
      /anonymous_with_sender/,
    );
  });

  it("rejects unknown recipients and self-messages", async () => {
    expect(await errorOf(t.submit({ recipientId: crypto.randomUUID(), content: "x" }))).toMatch(
      /recipient_not_found/,
    );
    expect(
      await errorOf(t.submit({ recipientId: alice, content: "x", mode: "identified", senderId: alice })),
    ).toMatch(/self_message/);
  });

  it("enforces content length in the database", async () => {
    expect(await errorOf(t.submit({ recipientId: alice, content: "   " }))).toMatch(/messages_content_length/);
    expect(await errorOf(t.submit({ recipientId: alice, content: "a".repeat(501) }))).toMatch(
      /messages_content_length/,
    );
  });

  it("respects the recipient's privacy preferences", async () => {
    await t.db.query(`update public.profiles set allow_anonymous = false where id = $1`, [bob]);
    expect(await errorOf(t.submit({ recipientId: bob, content: "hey" }))).toMatch(/anonymous_disabled/);
    await t.db.query(`update public.profiles set allow_anonymous = true, accepting_messages = false where id = $1`, [
      bob,
    ]);
    expect(await errorOf(t.submit({ recipientId: bob, content: "hey" }))).toMatch(/recipient_paused/);
    await t.db.query(`update public.profiles set accepting_messages = true where id = $1`, [bob]);
  });

  it("rejects duplicate content from the same sender within 10 minutes", async () => {
    await t.submit({ recipientId: bob, content: "spam", ipHash: "spammer", contentHash: "same" });
    expect(
      await errorOf(t.submit({ recipientId: bob, content: "spam", ipHash: "spammer", contentHash: "same" })),
    ).toMatch(/duplicate_message/);
  });

  it("silently drops messages from blocked senders", async () => {
    await t.db.query(
      `insert into public.blocks (blocker_id, blocked_identifier, label) values ($1, 'anon:blocked-sender', 'x')`,
      [bob],
    );
    const before = await t.db.query<{ n: number }>(
      `select count(*)::int as n from public.messages where recipient_id = $1`,
      [bob],
    );
    const id = await t.submit({ recipientId: bob, content: "still here", blockIdentifiers: ["anon:blocked-sender"] });
    expect(id).toBeNull();
    const after = await t.db.query<{ n: number }>(
      `select count(*)::int as n from public.messages where recipient_id = $1`,
      [bob],
    );
    expect(after.rows[0].n).toBe(before.rows[0].n);
  });
});

describe("abuse metadata", () => {
  it("is invisible to every client role", async () => {
    for (const [role, uid] of [
      ["anon", null],
      ["authenticated", alice],
    ] as const) {
      const err = await errorOf(t.as(role, uid, (db) => db.query(`select * from public.message_sender_meta`)));
      expect(err).toMatch(/permission denied/);
    }
  });

  it("is purged after 30 days", async () => {
    const id = (await t.submit({ recipientId: alice, content: "old" }))!;
    await t.db.query(`update public.message_sender_meta set created_at = now() - interval '31 days' where message_id = $1`, [
      id,
    ]);
    await t.db.query(`select public.purge_expired_abuse_metadata()`);
    const res = await t.db.query(`select 1 from public.message_sender_meta where message_id = $1`, [id]);
    expect(res.rows).toHaveLength(0);
  });

  it("hides the rate limit table from clients", async () => {
    const err = await errorOf(t.as("authenticated", alice, (db) => db.query(`select * from public.rate_limits`)));
    expect(err).toMatch(/permission denied/);
  });
});

describe("rate_limit_hit", () => {
  it("allows up to the limit within a window, then refuses", async () => {
    const results: boolean[] = [];
    for (let i = 0; i < 4; i++) {
      const res = await t.as("service_role", null, (db) =>
        db.query<{ ok: boolean }>(`select public.rate_limit_hit('test-key', 3, 60) as ok`),
      );
      results.push(res.rows[0].ok);
    }
    expect(results).toEqual([true, true, true, false]);
  });

  it("cannot be called by clients", async () => {
    const err = await errorOf(
      t.as("anon", null, (db) => db.query(`select public.rate_limit_hit('k', 1, 60)`)),
    );
    expect(err).toMatch(/permission denied/);
  });
});

describe("replies", () => {
  let message: string;

  beforeAll(async () => {
    message = (await t.submit({ recipientId: alice, content: "What's your favourite colour?" }))!;
  });

  it("lets the recipient reply to their own message", async () => {
    const res = await t.as("authenticated", alice, (db) =>
      db.query(`insert into public.replies (message_id, user_id, content) values ($1, $2, 'Purple!') returning id`, [
        message,
        alice,
      ]),
    );
    expect(res.rows).toHaveLength(1);
  });

  it("refuses replies from anyone else, even when they forge user_id", async () => {
    const other = (await t.submit({ recipientId: alice, content: "another" }))!;
    for (const forgedUser of [mallory, alice]) {
      const err = await errorOf(
        t.as("authenticated", mallory, (db) =>
          db.query(`insert into public.replies (message_id, user_id, content) values ($1, $2, 'nope')`, [
            other,
            forgedUser,
          ]),
        ),
      );
      expect(err).toMatch(/row-level security/);
    }
  });

  it("refuses replies from anonymous visitors", async () => {
    const err = await errorOf(
      t.as("anon", null, (db) =>
        db.query(`insert into public.replies (message_id, user_id, content) values ($1, $2, 'x')`, [message, alice]),
      ),
    );
    expect(err).toMatch(/permission denied/);
  });

  it("lets the recipient edit their reply's content and visibility (what the reply API does)", async () => {
    const res = await t.as("authenticated", alice, (db) =>
      db.query(
        `update public.replies set content = 'Lilac!', is_public = true
          where message_id = $1 and user_id = $2 returning content`,
        [message, alice],
      ),
    );
    expect(res.rows).toEqual([{ content: "Lilac!" }]);
    await t.db.query(`update public.replies set content = 'Purple!' where message_id = $1`, [message]);
  });

  it("rejects PostgREST-style upserts, whose DO UPDATE sets message_id/user_id", async () => {
    // The API must not use .upsert(): this is the statement it would send.
    const err = await errorOf(
      t.as("authenticated", alice, (db) =>
        db.query(
          `insert into public.replies (message_id, user_id, content, is_public) values ($1, $2, 'x', true)
           on conflict (message_id) do update set message_id = excluded.message_id, user_id = excluded.user_id,
             content = excluded.content, is_public = excluded.is_public`,
          [message, alice],
        ),
      ),
    );
    expect(err).toMatch(/permission denied/);
  });

  it("hides replies from other users", async () => {
    const res = await t.as("authenticated", mallory, (db) => db.query(`select * from public.replies`));
    expect(res.rows).toHaveLength(0);
  });

  it("never lets visitors or other users list someone's answers", async () => {
    for (const [role, uid] of [["anon", null], ["authenticated", mallory]] as const) {
      await expect(
        t.as(role, uid, (db) => db.query(`select * from public.get_public_answers('alice')`)),
      ).rejects.toThrow(/permission denied/);
    }
  });

  it("makes new replies private by default", async () => {
    const res = await t.db.query<{ column_default: string }>(
      `select column_default from information_schema.columns where table_name = 'replies' and column_name = 'is_public'`,
    );
    expect(res.rows[0].column_default).toBe("false");
  });

  describe("get_public_answer (permalinks)", () => {
    let replyId: string;
    const one = (username: string, id: string) =>
      t.as("anon", null, (db) =>
        db.query<Record<string, unknown>>(`select * from public.get_public_answer($1, $2)`, [username, id]),
      );

    beforeAll(async () => {
      const res = await t.db.query<{ id: string }>(`select id from public.replies where message_id = $1`, [message]);
      replyId = res.rows[0].id;
    });

    it("returns one public answer with the profile, but no sender identity", async () => {
      const res = await one("ALICE", replyId);
      expect(res.rows).toHaveLength(1);
      expect(res.rows[0]).toMatchObject({ reply_id: replyId, answer: "Purple!", username: "alice", display_name: "Alice" });
      expect(Object.keys(res.rows[0]).sort()).toEqual(
        ["answer", "answered_at", "avatar_url", "display_name", "prompt", "question", "reply_id", "username"].sort(),
      );
    });

    it("includes the prompt the sender was answering, or null", async () => {
      expect((await one("alice", replyId)).rows[0].prompt).toBeNull();
      await t.db.query(`update public.messages set prompt_id = 'admire-about-me', prompt = 'What do you admire about me?' where id = $1`, [message]);
      expect((await one("alice", replyId)).rows[0].prompt).toBe("What do you admire about me?");
      await t.db.query(`update public.messages set prompt_id = null, prompt = null where id = $1`, [message]);
    });

    it("won't resolve an answer under someone else's username", async () => {
      expect((await one("bob", replyId)).rows).toHaveLength(0);
    });

    it("hides private replies", async () => {
      await t.db.query(`update public.replies set is_public = false where id = $1`, [replyId]);
      expect((await one("alice", replyId)).rows).toHaveLength(0);
      await t.db.query(`update public.replies set is_public = true where id = $1`, [replyId]);
    });

    it("hides answers when the profile turns them off", async () => {
      await t.db.query(`update public.profiles set show_answers = false where id = $1`, [alice]);
      expect((await one("alice", replyId)).rows).toHaveLength(0);
      await t.db.query(`update public.profiles set show_answers = true where id = $1`, [alice]);
    });
  });
});

describe("reports", () => {
  let message: string;

  beforeAll(async () => {
    message = (await t.submit({ recipientId: alice, content: "You are awful" }))!;
  });

  it("lets recipients report messages and snapshots content server-side", async () => {
    await t.as("authenticated", alice, (db) =>
      db.query(`insert into public.reports (message_id, reporter_id, reason) values ($1, $2, 'harassment')`, [
        message,
        alice,
      ]),
    );
    const res = await t.db.query<{ message_content: string; status: string }>(
      `select message_content, status from public.reports where message_id = $1`,
      [message],
    );
    expect(res.rows[0]).toEqual({ message_content: "You are awful", status: "pending" });
  });

  it("does not let clients forge the snapshot or status", async () => {
    const err = await errorOf(
      t.as("authenticated", alice, (db) =>
        db.query(
          `insert into public.reports (message_id, reporter_id, reason, message_content) values ($1, $2, 'spam', 'fake')`,
          [message, alice],
        ),
      ),
    );
    expect(err).toMatch(/permission denied/);
  });

  it("refuses reports on messages the user did not receive", async () => {
    const err = await errorOf(
      t.as("authenticated", mallory, (db) =>
        db.query(`insert into public.reports (message_id, reporter_id, reason) values ($1, $2, 'spam')`, [
          message,
          mallory,
        ]),
      ),
    );
    expect(err).toMatch(/row-level security/);
  });

  it("keeps the report after the message is deleted", async () => {
    await t.as("authenticated", alice, (db) => db.query(`delete from public.messages where id = $1`, [message]));
    const res = await t.db.query<{ message_id: string | null; message_content: string }>(
      `select message_id, message_content from public.reports where reporter_id = $1`,
      [alice],
    );
    expect(res.rows[0]).toEqual({ message_id: null, message_content: "You are awful" });
  });

  it("only lets moderators review reports", async () => {
    const userAttempt = await t.as("authenticated", alice, (db) =>
      db.query(`update public.reports set status = 'dismissed'`),
    );
    expect(userAttempt.affectedRows).toBe(0);

    await t.db.query(`insert into public.moderators (user_id) values ($1)`, [mallory]);
    const modView = await t.as("authenticated", mallory, (db) => db.query(`select id from public.reports`));
    expect(modView.rows.length).toBeGreaterThan(0);
    const modUpdate = await t.as("authenticated", mallory, (db) =>
      db.query(`update public.reports set status = 'dismissed'`),
    );
    expect(modUpdate.affectedRows).toBeGreaterThan(0);
    await t.db.query(`delete from public.moderators where user_id = $1`, [mallory]);
  });
});

describe("blocks", () => {
  it("hides the blocked identifier column from its owner", async () => {
    await t.db.query(
      `insert into public.blocks (blocker_id, blocked_identifier, label) values ($1, 'anon:abc123', 'excerpt')`,
      [alice],
    );
    const ok = await t.as("authenticated", alice, (db) => db.query(`select id, label from public.blocks`));
    expect(ok.rows).toHaveLength(1);
    const err = await errorOf(
      t.as("authenticated", alice, (db) => db.query(`select blocked_identifier from public.blocks`)),
    );
    expect(err).toMatch(/permission denied/);
  });

  it("does not let users create or see other users' blocks", async () => {
    const insert = await errorOf(
      t.as("authenticated", mallory, (db) =>
        db.query(`insert into public.blocks (blocker_id, blocked_identifier) values ($1, 'anon:x')`, [alice]),
      ),
    );
    expect(insert).toMatch(/permission denied/);
    const view = await t.as("authenticated", mallory, (db) => db.query(`select id from public.blocks`));
    expect(view.rows).toHaveLength(0);
  });
});

describe("notifications", () => {
  it("are created for new messages and visible only to the recipient", async () => {
    await t.submit({ recipientId: bob, content: "ping" });
    const own = await t.as("authenticated", bob, (db) => db.query(`select id from public.notifications`));
    expect(own.rows.length).toBeGreaterThan(0);
    const other = await t.as("authenticated", mallory, (db) => db.query(`select id from public.notifications`));
    expect(other.rows).toHaveLength(0);
  });
});

describe("account deletion", () => {
  it("cascades to the profile and inbox, and detaches identified sent messages", async () => {
    const carol = await t.createUser("carol");
    const toCarol = (await t.submit({ recipientId: carol, content: "for carol" }))!;
    const fromCarol = (await t.submit({
      recipientId: alice,
      content: "from carol",
      mode: "identified",
      senderId: carol,
      ipHash: "carol-ip",
    }))!;

    await t.db.query(`delete from auth.users where id = $1`, [carol]);

    expect((await t.db.query(`select 1 from public.profiles where id = $1`, [carol])).rows).toHaveLength(0);
    expect((await t.db.query(`select 1 from public.messages where id = $1`, [toCarol])).rows).toHaveLength(0);
    const sent = await t.db.query<{ sender_id: string | null }>(`select sender_id from public.messages where id = $1`, [
      fromCarol,
    ]);
    expect(sent.rows[0].sender_id).toBeNull();
  });
});

describe("storage policies", () => {
  it("only lets users write to their own avatar folder", async () => {
    const own = await t.as("authenticated", alice, (db) =>
      db.query(`insert into storage.objects (bucket_id, name) values ('avatars', $1) returning id`, [
        `${alice}/avatar.png`,
      ]),
    );
    expect(own.rows).toHaveLength(1);
    const err = await errorOf(
      t.as("authenticated", mallory, (db) =>
        db.query(`insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [`${alice}/evil.png`]),
      ),
    );
    expect(err).toMatch(/row-level security/);
  });
});

describe("profile backfill migration", () => {
  it("creates missing profiles with the requested or a fallback username, and is idempotent", async () => {
    const { readFileSync } = await import("node:fs");
    const path = await import("node:path");
    const sql = readFileSync(
      path.resolve(__dirname, "../../supabase/migrations/20261222000100_backfill_profiles.sql"),
      "utf8",
    );
    const early = "aaaaaaaa-0000-4000-8000-000000000001";
    const taken = "aaaaaaaa-0000-4000-8000-000000000002";
    await t.db.query(`alter table auth.users disable trigger on_auth_user_created`);
    await t.db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'early@x.test', $2)`, [
      early,
      JSON.stringify({ username: "Early_Bird", display_name: "Early" }),
    ]);
    await t.db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'taken@x.test', $2)`, [
      taken,
      JSON.stringify({ username: "alice" }),
    ]);
    await t.db.query(`alter table auth.users enable trigger on_auth_user_created`);

    await t.db.exec(sql);
    await t.db.exec(sql); // re-running must not fail or duplicate

    const res = await t.db.query<{ id: string; username: string; display_name: string }>(
      `select id, username, display_name from public.profiles where id = any($1) order by username`,
      [[early, taken]],
    );
    expect(res.rows).toEqual([
      { id: early, username: "early_bird", display_name: "Early" },
      { id: taken, username: "user_aaaaaaaa0000", display_name: "user_aaaaaaaa0000" },
    ]);
  });
});

describe("push_subscriptions", () => {
  const endpoint = "https://push.example.com/send/abc";

  beforeAll(async () => {
    await t.db.query(`insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, $2, 'BKey', 'auth')`, [
      alice,
      endpoint,
    ]);
  });

  it("is invisible to every client role, including the owner", async () => {
    for (const [role, uid] of [["anon", null], ["authenticated", alice], ["authenticated", mallory]] as const) {
      expect(await errorOf(t.as(role, uid, (db) => db.query(`select * from public.push_subscriptions`)))).toMatch(
        /permission denied/,
      );
    }
  });

  it("can't be written by clients", async () => {
    const err = await errorOf(
      t.as("authenticated", mallory, (db) =>
        db.query(`insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, 'https://x.test/1', 'k', 'a')`, [
          mallory,
        ]),
      ),
    );
    expect(err).toMatch(/permission denied/);
  });

  it("keeps one row per endpoint and only accepts https endpoints", async () => {
    expect(
      await errorOf(
        t.db.query(`insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, $2, 'k', 'a')`, [bob, endpoint]),
      ),
    ).toMatch(/duplicate key/);
    expect(
      await errorOf(
        t.db.query(`insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, 'http://x.test', 'k', 'a')`, [bob]),
      ),
    ).toMatch(/push_subscriptions_endpoint_https/);
  });
});
