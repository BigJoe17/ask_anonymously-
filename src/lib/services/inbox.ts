import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { InboxMessage } from "@/lib/types";

type Client = SupabaseClient<Database>;

const SELECT = `
  id, content, sender_mode, is_read, created_at, archived_at, reaction, prompt, is_flagged,
  sender:profiles!messages_sender_id_fkey ( username, display_name, avatar_url ),
  reply:replies ( id, content, is_public, created_at, updated_at )
`;
const SELECT_ANSWERED = SELECT.replace("reply:replies (", "reply:replies!inner (");

type Row = {
  id: string;
  content: string;
  sender_mode: "anonymous" | "identified";
  is_read: boolean;
  created_at: string;
  archived_at: string | null;
  reaction: InboxMessage["reaction"];
  prompt: string | null;
  is_flagged: boolean;
  sender: { username: string; display_name: string; avatar_url: string | null } | null;
  reply:
    | { id: string; content: string; is_public: boolean; created_at: string; updated_at: string }
    | { id: string; content: string; is_public: boolean; created_at: string; updated_at: string }[]
    | null;
};

export function toInboxMessage(row: Row): InboxMessage {
  const reply = Array.isArray(row.reply) ? (row.reply[0] ?? null) : row.reply;
  return {
    id: row.id,
    content: row.content,
    senderMode: row.sender_mode,
    isRead: row.is_read,
    createdAt: row.created_at,
    // Defence in depth: never attach a sender to an anonymous message.
    sender:
      row.sender_mode === "identified" && row.sender
        ? { username: row.sender.username, displayName: row.sender.display_name, avatarUrl: row.sender.avatar_url }
        : null,
    reply: reply
      ? {
          id: reply.id,
          content: reply.content,
          isPublic: reply.is_public,
          createdAt: reply.created_at,
          updatedAt: reply.updated_at,
        }
      : null,
    archivedAt: row.archived_at,
    reaction: row.reaction,
    prompt: row.prompt,
    flagged: row.is_flagged,
  };
}

/**
 * Lists the signed-in user's messages. RLS restricts rows to the recipient; the
 * explicit recipient filter keeps the query plan on the recipient index.
 */
export async function listInbox(
  supabase: Client,
  userId: string,
  opts: { filter?: "all" | "unread" | "answered" | "archived"; limit?: number; cursor?: string },
): Promise<{ messages: InboxMessage[]; nextCursor: string | null }> {
  const limit = opts.limit ?? 20;
  let query = supabase
    .from("messages")
    .select(opts.filter === "answered" ? SELECT_ANSWERED : SELECT)
    .eq("recipient_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit + 1);

  // Archived messages only appear under the archive filter.
  query = opts.filter === "archived" ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  if (opts.filter === "unread") query = query.eq("is_read", false);
  if (opts.cursor) query = query.lt("created_at", opts.cursor);

  const { data, error } = await query;
  if (error) throw new Error(`listInbox failed: ${error.message}`);

  const rows = (data ?? []) as unknown as Row[];
  const page = rows.slice(0, limit).map(toInboxMessage);
  return {
    messages: page,
    nextCursor: rows.length > limit ? (page.at(-1)?.createdAt ?? null) : null,
  };
}

export async function getInboxMessage(supabase: Client, userId: string, id: string): Promise<InboxMessage | null> {
  const { data, error } = await supabase
    .from("messages")
    .select(SELECT)
    .eq("id", id)
    .eq("recipient_id", userId)
    .maybeSingle();
  if (error) throw new Error(`getInboxMessage failed: ${error.message}`);
  return data ? toInboxMessage(data as unknown as Row) : null;
}

export async function getInboxStats(supabase: Client, userId: string) {
  const [total, unread, answered] = await Promise.all([
    supabase.from("messages").select("id", { count: "exact", head: true }).eq("recipient_id", userId),
    supabase
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("recipient_id", userId)
      .eq("is_read", false),
    supabase.from("replies").select("id", { count: "exact", head: true }).eq("user_id", userId),
  ]);
  return { total: total.count ?? 0, unread: unread.count ?? 0, answered: answered.count ?? 0 };
}
