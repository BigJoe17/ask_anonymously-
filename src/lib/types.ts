import type { Reaction, SenderMode } from "@/lib/validation/schemas";

/** Client-safe shapes shared by server code, API responses and components. */

export type PublicSender = {
  username: string;
  displayName: string;
  avatarUrl: string | null;
};

export type InboxReply = {
  id: string;
  content: string;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
};

export type InboxMessage = {
  id: string;
  content: string;
  senderMode: SenderMode;
  isRead: boolean;
  createdAt: string;
  /** Only present for identified messages whose sender still has an account. */
  sender: PublicSender | null;
  reply: InboxReply | null;
  /** When the recipient archived it; null while it's in the inbox. */
  archivedAt: string | null;
  /** The recipient's own reaction. Never shown to the sender or the public. */
  reaction: Reaction | null;
  /** The prompt the sender was answering, as it read when they sent it. */
  prompt: string | null;
  /** Automatic checks think this may be abusive: shown behind a warning. */
  flagged: boolean;
};

export type PublicProfile = {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  acceptingMessages: boolean;
  allowAnonymous: boolean;
  allowIdentified: boolean;
  showAnswers: boolean;
  /** Prompt ids pinned to the main link, in the owner's order. */
  featuredPrompts: string[];
};

export type PublicAnswer = {
  id: string;
  question: string;
  answer: string;
  answeredAt: string;
};

export type SharedAnswer = PublicAnswer & {
  /** The prompt the sender was answering, if they picked one. */
  prompt: string | null;
  username: string;
  displayName: string;
  avatarUrl: string | null;
};

export type AppNotification = {
  id: string;
  type: "new_message" | "report_reviewed";
  messageId: string | null;
  isRead: boolean;
  createdAt: string;
};
