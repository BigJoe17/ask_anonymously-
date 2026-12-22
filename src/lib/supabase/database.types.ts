/**
 * Database types for the ASKLY schema.
 *
 * Hand-written to match supabase/migrations in the same shape the Supabase CLI
 * generates. After connecting a project, regenerate with:
 *   npm run db:types        (local stack)
 *   npm run db:types:remote (linked project)
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "13.0.5";
  };
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          username: string;
          display_name: string;
          bio: string;
          avatar_url: string | null;
          accepting_messages: boolean;
          allow_anonymous: boolean;
          allow_identified: boolean;
          show_answers: boolean;
          featured_prompts: string[];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          username: string;
          display_name?: string;
          bio?: string;
          avatar_url?: string | null;
          accepting_messages?: boolean;
          allow_anonymous?: boolean;
          allow_identified?: boolean;
          show_answers?: boolean;
          featured_prompts?: string[];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          username?: string;
          display_name?: string;
          bio?: string;
          avatar_url?: string | null;
          accepting_messages?: boolean;
          allow_anonymous?: boolean;
          allow_identified?: boolean;
          show_answers?: boolean;
          featured_prompts?: string[];
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      moderators: {
        Row: { user_id: string; created_at: string };
        Insert: { user_id: string; created_at?: string };
        Update: { user_id?: string; created_at?: string };
        Relationships: [
          {
            foreignKeyName: "moderators_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          id: string;
          recipient_id: string;
          sender_id: string | null;
          content: string;
          sender_mode: "anonymous" | "identified";
          is_read: boolean;
          created_at: string;
          archived_at: string | null;
          reaction: "love" | "laugh" | "wow" | "sad" | "fire" | "eyes" | null;
          prompt_id: string | null;
          prompt: string | null;
          is_flagged: boolean;
        };
        Insert: {
          id?: string;
          recipient_id: string;
          sender_id?: string | null;
          content: string;
          sender_mode: "anonymous" | "identified";
          is_read?: boolean;
          created_at?: string;
          archived_at?: string | null;
          reaction?: "love" | "laugh" | "wow" | "sad" | "fire" | "eyes" | null;
          prompt_id?: string | null;
          prompt?: string | null;
          is_flagged?: boolean;
        };
        Update: {
          id?: string;
          recipient_id?: string;
          sender_id?: string | null;
          content?: string;
          sender_mode?: "anonymous" | "identified";
          is_read?: boolean;
          created_at?: string;
          archived_at?: string | null;
          reaction?: "love" | "laugh" | "wow" | "sad" | "fire" | "eyes" | null;
          prompt_id?: string | null;
          prompt?: string | null;
          is_flagged?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "messages_recipient_id_fkey";
            columns: ["recipient_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_sender_id_fkey";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      message_sender_meta: {
        Row: {
          id: string;
          message_id: string | null;
          recipient_id: string;
          ip_hash: string | null;
          content_hash: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          message_id?: string | null;
          recipient_id: string;
          ip_hash?: string | null;
          content_hash: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          message_id?: string | null;
          recipient_id?: string;
          ip_hash?: string | null;
          content_hash?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "message_sender_meta_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: true;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
        ];
      };
      replies: {
        Row: {
          id: string;
          message_id: string;
          user_id: string;
          content: string;
          is_public: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          message_id: string;
          user_id: string;
          content: string;
          is_public?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          message_id?: string;
          user_id?: string;
          content?: string;
          is_public?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "replies_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: true;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "replies_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      reports: {
        Row: {
          id: string;
          message_id: string | null;
          reporter_id: string | null;
          reason: ReportReason;
          details: string;
          message_content: string;
          message_sender_mode: "anonymous" | "identified" | null;
          message_sender_id: string | null;
          status: ReportStatus;
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          message_id?: string | null;
          reporter_id?: string | null;
          reason: ReportReason;
          details?: string;
          message_content?: string;
          message_sender_mode?: "anonymous" | "identified" | null;
          message_sender_id?: string | null;
          status?: ReportStatus;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          message_id?: string | null;
          reporter_id?: string | null;
          reason?: ReportReason;
          details?: string;
          message_content?: string;
          message_sender_mode?: "anonymous" | "identified" | null;
          message_sender_id?: string | null;
          status?: ReportStatus;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reports_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
        ];
      };
      blocks: {
        Row: {
          id: string;
          blocker_id: string;
          blocked_identifier: string;
          blocked_user_id: string | null;
          label: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          blocker_id: string;
          blocked_identifier: string;
          blocked_user_id?: string | null;
          label?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          blocker_id?: string;
          blocked_identifier?: string;
          blocked_user_id?: string | null;
          label?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          message_id: string | null;
          type: NotificationType;
          is_read: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          message_id?: string | null;
          type: NotificationType;
          is_read?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          message_id?: string | null;
          type?: NotificationType;
          is_read?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          user_agent: string | null;
          created_at: string;
          last_success_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          user_agent?: string | null;
          created_at?: string;
          last_success_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          endpoint?: string;
          p256dh?: string;
          auth?: string;
          user_agent?: string | null;
          created_at?: string;
          last_success_at?: string | null;
        };
        Relationships: [];
      };
      rate_limits: {
        Row: { key: string; window_start: string; hits: number };
        Insert: { key: string; window_start: string; hits?: number };
        Update: { key?: string; window_start?: string; hits?: number };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      submit_message: {
        Args: {
          p_recipient_id: string;
          p_content: string;
          p_sender_mode: string;
          p_sender_id: string | null;
          p_ip_hash: string | null;
          p_content_hash: string;
          p_block_identifiers: string[];
          p_prompt_id?: string | null;
          p_prompt?: string | null;
          p_flagged?: boolean;
        };
        Returns: string | null;
      };
      rate_limit_hit: {
        Args: { p_key: string; p_limit: number; p_window_seconds: number };
        Returns: boolean;
      };
      get_public_answers: {
        Args: { p_username: string; p_limit?: number };
        Returns: { reply_id: string; question: string; answer: string; answered_at: string }[];
      };
      get_public_answer: {
        Args: { p_username: string; p_reply_id: string };
        Returns: {
          reply_id: string;
          prompt: string | null;
          question: string;
          answer: string;
          answered_at: string;
          username: string;
          display_name: string;
          avatar_url: string | null;
        }[];
      };
      is_moderator: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_reserved_username: { Args: { p_username: string }; Returns: boolean };
      purge_expired_abuse_metadata: { Args: Record<PropertyKey, never>; Returns: undefined };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

export type ReportReason = "spam" | "harassment" | "hate" | "threat" | "self_harm" | "sexual" | "other";
export type ReportStatus = "pending" | "reviewing" | "actioned" | "dismissed";
export type NotificationType = "new_message" | "report_reviewed";

type PublicSchema = Database["public"];
export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"];
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"];
