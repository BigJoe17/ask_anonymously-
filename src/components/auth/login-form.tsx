"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { login, type AuthFormState } from "@/app/(auth)/actions";
import { Field, FormAlert, SubmitButton } from "./form-bits";

const LINK_ERRORS: Record<string, string> = {
  link_invalid: "That link is invalid or has expired. Please try again.",
};

export function LoginForm() {
  const searchParams = useSearchParams();
  const next = searchParams.get("next") ?? "";
  const linkError = LINK_ERRORS[searchParams.get("error") ?? ""];
  const [state, action] = useActionState<AuthFormState, FormData>(login, {});

  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      {state.error || linkError ? <FormAlert>{state.error ?? linkError}</FormAlert> : null}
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
        autoComplete="current-password"
        required
        errors={state.fields?.password}
      />
      <div className="flex justify-end">
        <Link href="/forgot-password" className="text-sm font-medium text-foreground hover:underline">
          Forgot password?
        </Link>
      </div>
      <SubmitButton>Log in</SubmitButton>
    </form>
  );
}
