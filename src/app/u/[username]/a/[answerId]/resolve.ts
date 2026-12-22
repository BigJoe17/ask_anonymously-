import "server-only";
import { getPublicAnswer } from "@/lib/services/public-profile";
import { usernameSchema, uuidSchema } from "@/lib/validation/schemas";

export type AnswerParams = Promise<{ username: string; answerId: string }>;

/** Validates the route params, then loads the public answer (null if hidden or missing). */
export async function resolveAnswer(params: AnswerParams) {
  const { username, answerId } = await params;
  const u = usernameSchema.safeParse(decodeURIComponent(username));
  const id = uuidSchema.safeParse(answerId);
  if (!u.success || !id.success) return null;
  return getPublicAnswer(u.data, id.data);
}
