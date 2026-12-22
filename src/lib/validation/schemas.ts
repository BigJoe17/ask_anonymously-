import { z } from "zod";

export const LIMITS = {
  messageMax: 500,
  replyMax: 500,
  bioMax: 160,
  displayNameMax: 50,
  reportDetailsMax: 500,
  usernameMin: 3,
  usernameMax: 20,
  passwordMin: 8,
} as const;

/** Keep in sync with public.is_reserved_username() in the core migration. */
export const RESERVED_USERNAMES = new Set([
  "admin", "administrator", "api", "app", "askly", "auth", "dashboard",
  "help", "inbox", "login", "logout", "me", "moderation", "moderator",
  "null", "privacy", "root", "settings", "signup", "support", "system",
  "terms", "u", "undefined", "user", "www",
]);

/** Remove control characters (except newlines/tabs) and trim. */
export function normalizeText(value: string): string {
  return value
    .normalize("NFC")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
}

const text = (max: number, label: string) =>
  z
    .string({ error: `${label} is required.` })
    .transform(normalizeText)
    .pipe(
      z
        .string()
        .min(1, `${label} can't be empty.`)
        .max(max, `${label} must be ${max} characters or fewer.`),
    );

export const usernameSchema = z
  .string({ error: "Username is required." })
  .trim()
  .toLowerCase()
  .min(LIMITS.usernameMin, `Username must be at least ${LIMITS.usernameMin} characters.`)
  .max(LIMITS.usernameMax, `Username must be ${LIMITS.usernameMax} characters or fewer.`)
  .regex(/^[a-z0-9_]+$/, "Use only letters, numbers and underscores.")
  .refine((u) => !RESERVED_USERNAMES.has(u), "That username is reserved.");

export const displayNameSchema = z
  .string()
  .transform(normalizeText)
  .pipe(z.string().max(LIMITS.displayNameMax, `Display name must be ${LIMITS.displayNameMax} characters or fewer.`));

export const bioSchema = z
  .string()
  .transform(normalizeText)
  .pipe(z.string().max(LIMITS.bioMax, `Bio must be ${LIMITS.bioMax} characters or fewer.`));

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));

export const passwordSchema = z
  .string()
  .min(LIMITS.passwordMin, `Password must be at least ${LIMITS.passwordMin} characters.`)
  .max(72, "Password must be 72 characters or fewer.");

export const senderModeSchema = z.enum(["anonymous", "identified"]);
export type SenderMode = z.infer<typeof senderModeSchema>;

export const uuidSchema = z.uuid("Invalid id.");

// --- Auth ---------------------------------------------------------------------

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password."),
});

export const signupSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  username: usernameSchema,
  displayName: displayNameSchema.optional().default(""),
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const changeEmailSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({ password: passwordSchema, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, {
    message: "Passwords don't match.",
    path: ["confirmPassword"],
  });

// --- Messages -----------------------------------------------------------------

export const sendMessageSchema = z.object({
  username: usernameSchema,
  content: text(LIMITS.messageMax, "Message"),
  mode: senderModeSchema,
  captchaToken: z.string().max(4096).optional(),
  // Honeypot: real users never see or fill this field.
  website: z.string().max(200).optional(),
  // The prompt being answered, by id only: the server looks up its text.
  promptId: z
    .string()
    .regex(/^[a-z0-9-]{1,64}$/, "Unknown prompt.")
    .optional(),
});
export type SendMessageInput = z.input<typeof sendMessageSchema>;

export const listMessagesSchema = z.object({
  // "all" is the inbox (everything not archived); "archived" is the archive.
  filter: z.enum(["all", "unread", "answered", "archived"]).default("all"),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  // ISO timestamp of the oldest message already loaded.
  cursor: z.iso.datetime({ offset: true }).optional(),
});

export const REACTIONS = ["love", "laugh", "wow", "sad", "fire", "eyes"] as const;
export type Reaction = (typeof REACTIONS)[number];

export const updateMessageSchema = z
  .object({
    isRead: z.boolean(),
    archived: z.boolean(),
    // null clears the reaction.
    reaction: z.enum(REACTIONS).nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to update.");

export const replySchema = z.object({
  content: text(LIMITS.replyMax, "Reply"),
  isPublic: z.boolean().default(false),
});

// --- Safety -------------------------------------------------------------------

export const reportReasonSchema = z.enum(["spam", "harassment", "hate", "threat", "self_harm", "sexual", "other"]);

export const REPORT_REASON_LABELS: Record<z.infer<typeof reportReasonSchema>, string> = {
  spam: "Spam or scam",
  harassment: "Bullying or harassment",
  hate: "Hate speech",
  threat: "Threats or violence",
  self_harm: "Self-harm or suicide",
  sexual: "Sexual content",
  other: "Something else",
};

export const createReportSchema = z.object({
  messageId: uuidSchema,
  reason: reportReasonSchema,
  details: z
    .string()
    .transform(normalizeText)
    .pipe(z.string().max(LIMITS.reportDetailsMax, `Details must be ${LIMITS.reportDetailsMax} characters or fewer.`))
    .optional()
    .default(""),
  blockSender: z.boolean().optional().default(false),
});

export const reviewReportSchema = z.object({
  status: z.enum(["reviewing", "actioned", "dismissed"]),
  deleteMessage: z.boolean().optional().default(false),
});

export const createBlockSchema = z.object({ messageId: uuidSchema });

// --- Profile ------------------------------------------------------------------

export const updateProfileSchema = z
  .object({
    username: usernameSchema,
    displayName: displayNameSchema,
    bio: bioSchema,
    avatarUrl: z.url().max(500).nullable(),
    acceptingMessages: z.boolean(),
    allowAnonymous: z.boolean(),
    allowIdentified: z.boolean(),
    showAnswers: z.boolean(),
    // Questions pinned to the main link; checked against the catalogue in the route.
    featuredPrompts: z
      .array(z.string().regex(/^[a-z0-9-]{1,64}$/, "Unknown prompt."))
      .max(6, "Pin up to 6 questions.")
      .refine((ids) => new Set(ids).size === ids.length, "Each question can only be pinned once."),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to update.");
export type UpdateProfileInput = z.input<typeof updateProfileSchema>;

const base64Url = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .regex(/^[A-Za-z0-9_-]+={0,2}$/, "Must be base64url");

const pushEndpointSchema = z
  .url({ protocol: /^https$/ })
  .max(1024);

/** A browser PushSubscription as serialised by `subscription.toJSON()`. */
export const pushSubscriptionSchema = z.object({
  endpoint: pushEndpointSchema,
  keys: z.object({ p256dh: base64Url(256), auth: base64Url(64) }),
});

export const pushUnsubscribeSchema = z.object({ endpoint: pushEndpointSchema });

export const deleteAccountSchema = z.object({ confirmUsername: z.string().trim().toLowerCase() });
