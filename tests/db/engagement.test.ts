import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

// Archive, reactions, prompts and abuse flags (migration 20261222000400).

let t: TestDb;
let alice: string; // recipient
let mallory: string; // another user
let message: string;

beforeAll(async () => {
  t = await createTestDb();
  alice = await t.createUser("alice", "Alice");
  mallory = await t.createUser("mallory", "Mallory");
  message = (await t.submit({ recipientId: alice, content: "hello" }))!;
}, 60_000);

const errorOf = async (p: Promise<unknown>) => {
  try {
    await p;
    return null;
  } catch (e) {
    return (e as Error).message;
  }
};

const row = async () =>
  (
    await t.db.query<{ archived_at: string | null; reaction: string | null; is_flagged: boolean; prompt: string | null }>(
      `select archived_at, reaction, is_flagged, prompt from public.messages where id = $1`,
      [message],
    )
  ).rows[0];

describe("existing messages", () => {
  it("default to not archived, no reaction, no prompt and not flagged", async () => {
    expect(await row()).toEqual({ archived_at: null, reaction: null, is_flagged: false, prompt: null });
  });
});

describe("recipient-owned columns", () => {
  it("lets the recipient archive and react", async () => {
    await t.as("authenticated", alice, (db) =>
      db.query(`update public.messages set archived_at = now(), reaction = 'fire' where id = $1`, [message]),
    );
    const r = await row();
    expect(r.archived_at).not.toBeNull();
    expect(r.reaction).toBe("fire");
  });

  it("ignores another user's attempt to change them", async () => {
    const res = await t.as("authenticated", mallory, (db) =>
      db.query(`update public.messages set reaction = 'sad', archived_at = null where id = $1`, [message]),
    );
    expect(res.affectedRows).toBe(0);
    expect((await row()).reaction).toBe("fire");
  });

  it("blocks anonymous visitors", async () => {
    const err = await errorOf(
      t.as("anon", null, (db) => db.query(`update public.messages set reaction = 'sad' where id = $1`, [message])),
    );
    expect(err).toMatch(/permission denied/);
  });

  it("only accepts known reactions", async () => {
    const err = await errorOf(
      t.as("authenticated", alice, (db) =>
        db.query(`update public.messages set reaction = 'poop' where id = $1`, [message]),
      ),
    );
    expect(err).toMatch(/messages_reaction/);
  });
});

describe("server-owned columns", () => {
  it("can't be changed by the recipient", async () => {
    for (const sql of [
      `update public.messages set is_flagged = false where id = $1`,
      `update public.messages set prompt = 'x', prompt_id = 'x' where id = $1`,
    ]) {
      const err = await errorOf(t.as("authenticated", alice, (db) => db.query(sql, [message])));
      expect(err, sql).toMatch(/permission denied/);
    }
  });
});

describe("submit_message with a prompt and a flag", () => {
  it("stores both on the message", async () => {
    const id = await t.as("service_role", null, async (db) => {
      const res = await db.query<{ id: string }>(
        `select public.submit_message($1, 'your laugh', 'anonymous', null, 'ip-p', 'hash-p', '{}',
                'admire-about-me', 'What is one thing you admire about me?', true) as id`,
        [alice],
      );
      return res.rows[0].id;
    });
    const res = await t.db.query(`select prompt_id, prompt, is_flagged from public.messages where id = $1`, [id]);
    expect(res.rows[0]).toEqual({
      prompt_id: "admire-about-me",
      prompt: "What is one thing you admire about me?",
      is_flagged: true,
    });
  });

  it("requires the prompt id and text together", async () => {
    const err = await errorOf(
      t.as("service_role", null, (db) =>
        db.query(`select public.submit_message($1, 'x', 'anonymous', null, 'ip-q', 'hash-q', '{}', 'some-id', null)`, [
          alice,
        ]),
      ),
    );
    expect(err).toMatch(/messages_prompt_pair/);
  });

  it("can't be called by clients", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      const err = await errorOf(
        t.as(role, role === "anon" ? null : mallory, (db) =>
          db.query(
            `select public.submit_message($1, 'x', 'anonymous', null, null, 'h', '{}', null, null, false)`,
            [alice],
          ),
        ),
      );
      expect(err, role).toMatch(/permission denied/);
    }
  });

  it("only one submit_message exists (the old signature was dropped)", async () => {
    const res = await t.db.query(`select count(*)::int as n from pg_proc where proname = 'submit_message'`);
    expect(res.rows[0]).toEqual({ n: 1 });
  });
});

describe("questions pinned to the main link", () => {
  const set = (as: string, value: string[]) =>
    t.as("authenticated", as, (db) =>
      db.query(`update public.profiles set featured_prompts = $1 where id = $2`, [value, alice]),
    );

  it("default to none", async () => {
    const res = await t.db.query(`select featured_prompts from public.profiles where id = $1`, [alice]);
    expect(res.rows[0]).toEqual({ featured_prompts: [] });
  });

  it("can be set by the owner and read by anyone", async () => {
    await set(alice, ["admire-about-me", "rate-me"]);
    const res = await t.as("anon", null, (db) =>
      db.query(`select featured_prompts from public.profiles where username = 'alice'`),
    );
    expect(res.rows[0]).toEqual({ featured_prompts: ["admire-about-me", "rate-me"] });
  });

  it("can't be changed by someone else", async () => {
    const res = await set(mallory, ["red-flag"]);
    expect(res.affectedRows).toBe(0);
  });

  it("holds at most six well-formed ids", async () => {
    expect(await errorOf(set(alice, ["a", "b", "c", "d", "e", "f", "g"]))).toMatch(/featured_prompts_max/);
    expect(await errorOf(set(alice, ["Tell me something mean"]))).toMatch(/featured_prompts_format/);
  });
});
