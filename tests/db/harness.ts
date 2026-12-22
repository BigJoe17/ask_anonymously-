/**
 * In-process Postgres (PGlite) harness for testing the real SQL migrations and
 * RLS policies without Docker.
 *
 * It recreates the parts of a Supabase database that the migrations depend on:
 * the anon/authenticated/service_role roles, Supabase's broad default
 * privileges (so the tests prove our REVOKEs work), auth.users, auth.uid(), the
 * storage schema and the supabase_realtime publication.
 *
 * For the full Supabase stack, run `npm run test:db:supabase` (pgTAP) instead.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

const MIGRATIONS_DIR = path.resolve(__dirname, "../../supabase/migrations");

const SUPABASE_BOOTSTRAP = /* sql */ `
  create role anon nologin noinherit;
  create role authenticated nologin noinherit;
  create role service_role nologin noinherit bypassrls;

  grant usage on schema public to anon, authenticated, service_role;
  -- Mirror Supabase: new tables/functions in public are granted to the API roles.
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text unique,
    raw_user_meta_data jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(
      coalesce(
        current_setting('request.jwt.claim.sub', true),
        (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
      ),
      ''
    )::uuid
  $$;
  grant execute on function auth.uid() to anon, authenticated, service_role;

  create schema storage;
  grant usage on schema storage to anon, authenticated, service_role;
  create table storage.buckets (
    id text primary key,
    name text not null,
    public boolean default false,
    file_size_limit bigint,
    allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id),
    name text not null,
    owner uuid
  );
  alter table storage.objects enable row level security;
  grant all on storage.objects to authenticated;
  create function storage.foldername(name text) returns text[] language sql immutable as $$
    select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
  $$;
  grant execute on function storage.foldername(text) to anon, authenticated;

  create publication supabase_realtime;
`;

export type TestDb = {
  db: PGlite;
  /** Create an auth user (fires the profile trigger) and return its id. */
  createUser: (username: string, displayName?: string) => Promise<string>;
  /** Run queries as the given role, with an optional authenticated user id. */
  as: <T>(
    role: "anon" | "authenticated" | "service_role",
    userId: string | null,
    fn: (db: PGlite) => Promise<T>,
  ) => Promise<T>;
  /** Insert a message the way the server does (service role RPC). */
  submit: (opts: {
    recipientId: string;
    content: string;
    mode?: "anonymous" | "identified";
    senderId?: string | null;
    ipHash?: string | null;
    contentHash?: string;
    blockIdentifiers?: string[];
  }) => Promise<string | null>;
};

export async function createTestDb(): Promise<TestDb> {
  const db = new PGlite();
  await db.exec(SUPABASE_BOOTSTRAP);

  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    await db.exec(readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"));
  }

  const as: TestDb["as"] = async (role, userId, fn) => {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId ?? ""]);
    await db.exec(`set role ${role}`);
    try {
      return await fn(db);
    } finally {
      await db.exec(`reset role`);
      await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
    }
  };

  const createUser: TestDb["createUser"] = async (username, displayName) => {
    const id = randomUUID();
    await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [
      id,
      `${id}@example.test`,
      JSON.stringify({ username, display_name: displayName ?? username }),
    ]);
    return id;
  };

  const submit: TestDb["submit"] = (opts) =>
    as("service_role", null, async (conn) => {
      const res = await conn.query<{ id: string | null }>(
        `select public.submit_message($1, $2, $3, $4, $5, $6, $7) as id`,
        [
          opts.recipientId,
          opts.content,
          opts.mode ?? "anonymous",
          opts.senderId ?? null,
          opts.ipHash === undefined ? "iphash-default" : opts.ipHash,
          opts.contentHash ?? randomUUID(),
          opts.blockIdentifiers ?? [],
        ],
      );
      return res.rows[0]?.id ?? null;
    });

  return { db, createUser, as, submit };
}
