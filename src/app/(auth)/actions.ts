"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSiteUrl } from "@/lib/env";
import { safeNextPath } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/server";
import { createPublicClient } from "@/lib/supabase/public";
import {
  changeEmailSchema,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
} from "@/lib/validation/schemas";

export type AuthFormState = {
  error?: string;
  fields?: Record<string, string[] | undefined>;
  success?: string;
  values?: Record<string, string>;
};

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const fields: Record<string, string[]> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "_");
    (fields[key] ??= []).push(issue.message);
  }
  return fields;
}

const GENERIC = "Something went wrong. Please try again.";

/**
 * Clears every page the browser kept from the previous session. Shared layouts
 * (sidebar, account menu) are otherwise reused across navigations, so after
 * switching accounts the old person's name and avatar would keep showing.
 */
function forgetPreviousAccount() {
  revalidatePath("/", "layout");
}

export async function login(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = { email: String(formData.get("email") ?? "") };
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { fields: fieldErrors(parsed.error.issues), values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") {
      return { error: "Please confirm your email first. Check your inbox for the link.", values };
    }
    if (error.status === 429) return { error: "Too many attempts. Please wait a minute and try again.", values };
    // Same message for unknown email and wrong password (no account enumeration).
    return { error: "Incorrect email or password.", values };
  }

  forgetPreviousAccount();
  redirect(safeNextPath(formData.get("next")));
}

export async function signup(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = {
    email: String(formData.get("email") ?? ""),
    username: String(formData.get("username") ?? ""),
    displayName: String(formData.get("displayName") ?? ""),
  };
  const parsed = signupSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    username: formData.get("username"),
    displayName: formData.get("displayName") ?? "",
  });
  if (!parsed.success) return { fields: fieldErrors(parsed.error.issues), values };
  const { email, password, username, displayName } = parsed.data;

  const { data: taken } = await createPublicClient()
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (taken) return { fields: { username: ["That username is taken."] }, values };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { username, display_name: displayName || username },
      emailRedirectTo: `${getSiteUrl()}/auth/confirm?next=/dashboard`,
    },
  });

  if (error) {
    if (error.code === "weak_password") return { fields: { password: [error.message] }, values };
    if (error.status === 429) return { error: "Too many sign-up attempts. Please try again later.", values };
    console.error("[auth] signUp failed", error.code, error.message);
    return { error: GENERIC, values };
  }

  // Email confirmation disabled in the project: the user is signed in already.
  if (data.session) {
    forgetPreviousAccount();
    redirect("/dashboard");
  }

  redirect(`/check-email?email=${encodeURIComponent(email)}`);
}

export async function requestPasswordReset(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = forgotPasswordSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { fields: fieldErrors(parsed.error.issues) };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${getSiteUrl()}/auth/confirm?next=/reset-password`,
  });
  if (error && error.status === 429) return { error: "Too many requests. Please wait a minute and try again." };
  if (error) console.error("[auth] resetPasswordForEmail failed", error.code, error.message);

  // Always the same response, whether or not the account exists.
  return { success: "If an account exists for that email, a reset link is on its way." };
}

export async function updatePassword(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return { fields: fieldErrors(parsed.error.issues) };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Your reset link has expired. Request a new one." };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return { fields: { password: ["Choose a different password."] } };
    if (error.code === "weak_password") return { fields: { password: [error.message] } };
    console.error("[auth] updateUser failed", error.code, error.message);
    return { error: GENERIC };
  }

  return { success: "Password updated." };
}

/**
 * Starts an email change. Supabase emails a confirmation link (to both the old
 * and the new address when "Secure email change" is on); the address only
 * changes once the link is followed, via /auth/confirm.
 */
export async function updateEmail(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const raw = String(formData.get("email") ?? "");
  const parsed = changeEmailSchema.safeParse({ email: raw });
  if (!parsed.success) return { fields: fieldErrors(parsed.error.issues), values: { email: raw } };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Your session has expired. Log in again." };

  const email = parsed.data.email;
  if (email === user.email?.toLowerCase()) {
    return { fields: { email: ["That's already your email."] }, values: { email: raw } };
  }

  const { error } = await supabase.auth.updateUser(
    { email },
    { emailRedirectTo: `${getSiteUrl()}/auth/confirm?next=/settings` },
  );
  if (error) {
    if (error.status === 429) return { error: "Too many requests. Please wait a minute and try again.", values: { email: raw } };
    if (error.code === "email_exists") return { fields: { email: ["That email can't be used."] }, values: { email: raw } };
    if (error.code === "email_address_invalid") return { fields: { email: [error.message] }, values: { email: raw } };
    console.error("[auth] updateUser(email) failed", error.code, error.message);
    return { error: GENERIC, values: { email: raw } };
  }

  return {
    success: `Confirmation sent. Follow the link we emailed to ${email} (and your current address, if asked) to finish.`,
  };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  forgetPreviousAccount();
  redirect("/");
}
