import type { SenderMode } from "@/lib/validation/schemas";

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
};

export type PublicAnswer = {
  id: string;
  question: string;
  answer: string;
  answeredAt: string;
};

export type SharedAnswer = PublicAnswer & {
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
