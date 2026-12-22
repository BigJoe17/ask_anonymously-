"use client";

import { useActionState, useEffect, useState } from "react";
import { CheckCircle2Icon, Loader2Icon, XCircleIcon } from "lucide-react";
import { signup, type AuthFormState } from "@/app/(auth)/actions";
import { Input } from "@/components/ui/input";
import { usernameSchema } from "@/lib/validation/schemas";
import { Field, FormAlert, SubmitButton } from "./form-bits";

type Availability = { state: "idle" | "checking" | "available" | "unavailable"; reason?: string };

function useUsernameAvailability(raw: string): Availability {
  const value = raw.trim().toLowerCase();
  const local = value ? usernameSchema.safeParse(value) : null;
  const [remote, setRemote] = useState<{ value: string; available: boolean; reason?: string } | null>(null);

  useEffect(() => {
    if (!value || !usernameSchema.safeParse(value).success) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/username?u=${encodeURIComponent(value)}`, { signal: controller.signal });
        const json = await res.json();
        if (json.ok) setRemote({ value, available: json.data.available, reason: json.data.reason ?? undefined });
      } catch {
        // Ignore: the server re-checks availability on submit.
      }
    }, 350);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [value]);

  if (!value) return { state: "idle" };
  if (local && !local.success) return { state: "unavailable", reason: local.error.issues[0]?.message };
  if (remote?.value !== value) return { state: "checking" };
  return remote.available ? { state: "available" } : { state: "unavailable", reason: remote.reason };
}

export function SignupForm() {
  const [state, action] = useActionState<AuthFormState, FormData>(signup, {});
  const [username, setUsername] = useState(state.values?.username ?? "");
  const availability = useUsernameAvailability(username);
  const usernameError = state.fields?.username ?? (availability.state === "unavailable" ? [availability.reason ?? "Unavailable"] : undefined);

  return (
    <form action={action} className="space-y-4" noValidate>
      {state.error ? <FormAlert>{state.error}</FormAlert> : null}

      <Field id="username" label="Username" errors={usernameError} hint="Letters, numbers and underscores. 3–20 characters.">
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm text-muted-foreground">
            askly/u/
          </span>
          <Input
            id="username"
            name="username"
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ""))}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={20}
            required
            aria-invalid={usernameError?.length ? true : undefined}
            aria-describedby="username-status"
            className="h-11 rounded-xl pr-10 pl-[4.6rem]"
          />
          <span id="username-status" className="absolute inset-y-0 right-3 flex items-center" aria-live="polite">
            {availability.state === "checking" ? (
              <Loader2Icon className="size-4 animate-spin text-muted-foreground" aria-label="Checking availability" />
            ) : availability.state === "available" ? (
              <CheckCircle2Icon className="size-4 text-success" aria-label="Username available" />
            ) : availability.state === "unavailable" ? (
              <XCircleIcon className="size-4 text-destructive" aria-label="Username unavailable" />
            ) : null}
          </span>
        </div>
      </Field>

      <Field
        id="displayName"
        label="Display name (optional)"
        autoComplete="nickname"
        maxLength={50}
        defaultValue={state.values?.displayName}
        errors={state.fields?.displayName}
      />
      <Field
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.values?.email}
        errors={state.fields?.email}
      />
      <Field
        id="password"
        label="Password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        required
        errors={state.fields?.password}
        hint="At least 8 characters."
      />
      <SubmitButton>Create my link</SubmitButton>
      <p className="text-center text-xs text-muted-foreground">
        By signing up you agree to be kind. Abusive accounts and messages are removed.
      </p>
    </form>
  );
}
