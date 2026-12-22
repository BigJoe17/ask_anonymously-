/**
 * Question prompts and seasonal campaigns.
 *
 * A prompt is a question a user shares with their audience ("What's one thing
 * you admire about me?"). Visitors answer it through the normal profile page,
 * so a prompt reply is an ordinary message carrying `prompt_id` + `prompt`:
 * there is no second messaging system.
 *
 * The catalogue is static and lives in code on purpose: the server resolves a
 * prompt id to its text, so a visitor can't put arbitrary words into the
 * recipient's inbox under the banner of "your question". Ids are stable: once
 * shipped, change a prompt's wording but never reuse its id for a different
 * question (old messages keep the text they were sent with).
 */

export type PromptCategoryId =
  | "personal"
  | "honest"
  | "friends"
  | "confessions"
  | "growth"
  | "funny"
  | "year-end";

export type PromptCategory = {
  id: PromptCategoryId;
  label: string;
  emoji: string;
  /** Tailwind background class for the category tile. */
  tone: string;
  description: string;
};

export type Prompt = { id: string; category: PromptCategoryId; text: string };

export const PROMPT_CATEGORIES: readonly PromptCategory[] = [
  { id: "personal", label: "Personal", emoji: "🙋", tone: "bg-sun", description: "Get to know me better." },
  { id: "honest", label: "Honest opinions", emoji: "🪞", tone: "bg-primary/40", description: "Tell me what you really think." },
  { id: "friends", label: "Friends & relationships", emoji: "🤝", tone: "bg-mint", description: "About us, and the people around me." },
  { id: "confessions", label: "Confessions", emoji: "🤫", tone: "bg-blush", description: "Secrets you've been holding on to." },
  { id: "growth", label: "Life & growth", emoji: "🌱", tone: "bg-mint/60", description: "Advice, lessons and what's next." },
  { id: "funny", label: "Funny & random", emoji: "🤪", tone: "bg-sun/60", description: "Nothing serious, just vibes." },
  { id: "year-end", label: "End of year", emoji: "🎆", tone: "bg-primary/25", description: "Look back before the year closes." },
] as const;

export const PROMPTS: readonly Prompt[] = [
  // Personal
  { id: "first-impression", category: "personal", text: "What was your first impression of me?" },
  { id: "describe-me-3-words", category: "personal", text: "Describe me in three words." },
  { id: "ask-me-anything", category: "personal", text: "Ask me anything — I'll answer honestly." },
  { id: "what-do-i-remind-you-of", category: "personal", text: "What song, colour or animal do I remind you of?" },
  { id: "guess-about-me", category: "personal", text: "What's something you've always wondered about me?" },

  // Honest opinions
  { id: "honest-opinion", category: "honest", text: "Give me your honest opinion of me." },
  { id: "rate-me", category: "honest", text: "Rate me out of 10, and tell me why." },
  { id: "one-thing-to-change", category: "honest", text: "If you could change one thing about me, what would it be?" },
  { id: "underrated-trait", category: "honest", text: "What's my most underrated quality?" },
  { id: "red-flag", category: "honest", text: "What's my biggest red flag? Be gentle." },

  // Friendship and relationships
  { id: "how-did-we-meet", category: "friends", text: "Do you remember how we met?" },
  { id: "are-we-close", category: "friends", text: "How close do you think we are, really?" },
  { id: "friend-memory", category: "friends", text: "What's a moment with me you'll never forget?" },
  { id: "crush-on-me", category: "friends", text: "Have you ever had a crush on me?" },
  { id: "should-we-talk-more", category: "friends", text: "Should we talk more? Why haven't we?" },

  // Confessions
  { id: "confess-something", category: "confessions", text: "Confess something you've never told me." },
  { id: "secret-opinion", category: "confessions", text: "Tell me a secret opinion you have about me." },
  { id: "never-said", category: "confessions", text: "What's something you wanted to say to me but never did?" },
  { id: "guilty-pleasure", category: "confessions", text: "Confess your guiltiest pleasure." },
  { id: "jealous", category: "confessions", text: "Have you ever been jealous of me? Of what?" },

  // Life and personal growth
  { id: "advice-for-me", category: "growth", text: "What advice would you give me right now?" },
  { id: "where-in-5-years", category: "growth", text: "Where do you see me in five years?" },
  { id: "what-am-i-good-at", category: "growth", text: "What do you think I'm really good at?" },
  { id: "what-should-i-try", category: "growth", text: "What should I try that I've never done?" },
  { id: "proud-of-me", category: "growth", text: "What's something I did that made you proud?" },

  // Funny and random
  { id: "zombie-apocalypse", category: "funny", text: "Would I survive a zombie apocalypse? Be honest." },
  { id: "my-reality-show", category: "funny", text: "If I had a reality show, what would it be called?" },
  { id: "spirit-snack", category: "funny", text: "What snack am I?" },
  { id: "unpopular-opinion", category: "funny", text: "Send me your most unpopular opinion." },
  { id: "random-thought", category: "funny", text: "Tell me the most random thing on your mind." },

  // End-of-year reflections (also used by the seasonal campaign below)
  { id: "never-had-courage", category: "year-end", text: "What did you always want to tell me but never had the courage to?" },
  { id: "admire-about-me", category: "year-end", text: "What is one thing you admire about me?" },
  { id: "disappointed-you", category: "year-end", text: "Have I disappointed you in any way?" },
  { id: "favourite-memory", category: "year-end", text: "What is your favourite memory with me?" },
  { id: "advice-next-year", category: "year-end", text: "What advice would you give me going into 2027?" },
  { id: "leave-behind", category: "year-end", text: "What do you think I should leave behind in 2026?" },
  { id: "year-in-a-word", category: "year-end", text: "Describe my year in one word." },
] as const;

const BY_ID = new Map(PROMPTS.map((p) => [p.id, p]));

export const PROMPT_ID_PATTERN = /^[a-z0-9-]{1,64}$/;

export function getPrompt(id: string | null | undefined): Prompt | null {
  if (!id || !PROMPT_ID_PATTERN.test(id)) return null;
  return BY_ID.get(id) ?? null;
}

export function getCategory(id: PromptCategoryId): PromptCategory {
  return PROMPT_CATEGORIES.find((c) => c.id === id)!;
}

export function promptsIn(category: PromptCategoryId): Prompt[] {
  return PROMPTS.filter((p) => p.category === category);
}

/**
 * The prompt of the day: the same for everyone on a given UTC date, and
 * different from yesterday's. Year-end prompts are left to the campaign.
 */
export function dailyPrompt(date: Date = new Date()): Prompt {
  const pool = PROMPTS.filter((p) => p.category !== "year-end");
  const day = Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86_400_000);
  return pool[day % pool.length];
}

// --- Seasonal campaigns ---------------------------------------------------------

export type Campaign = {
  id: string;
  /** Turn a campaign off without deleting it. */
  enabled: boolean;
  title: string;
  tagline: string;
  emoji: string;
  /** ISO dates (inclusive start, exclusive end), UTC. */
  startsAt: string;
  endsAt: string;
  /** Prompt ids from the catalogue above, in display order. */
  promptIds: readonly string[];
};

/**
 * Seasonal campaigns. To run a new one, add an entry (and its prompts above);
 * to stop one early, set `enabled: false`. Only one campaign is shown at a
 * time: the first enabled entry whose window contains "now".
 */
export const CAMPAIGNS: readonly Campaign[] = [
  {
    id: "year-in-review-2026",
    enabled: true,
    title: "Before the Year Ends, Tell Me Something.",
    tagline: "Year in Review 2026 — say what you never said, before 2027 arrives.",
    emoji: "🎆",
    startsAt: "2026-12-01T00:00:00Z",
    endsAt: "2027-01-08T00:00:00Z",
    promptIds: [
      "never-had-courage",
      "admire-about-me",
      "disappointed-you",
      "favourite-memory",
      "advice-next-year",
      "leave-behind",
    ],
  },
];

export function activeCampaign(now: Date = new Date(), campaigns: readonly Campaign[] = CAMPAIGNS): Campaign | null {
  const t = now.getTime();
  return (
    campaigns.find((c) => c.enabled && Date.parse(c.startsAt) <= t && t < Date.parse(c.endsAt)) ?? null
  );
}

export function campaignPrompts(campaign: Campaign): Prompt[] {
  return campaign.promptIds.map((id) => getPrompt(id)).filter((p): p is Prompt => p !== null);
}

/** The text visitors see above the message box, e.g. on /u/name?p=… */
export function promptShareText(prompt: Prompt, url: string): string {
  return `${prompt.text}\n\nTell me anonymously on Askly 👇\n${url}`;
}
