"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset, updatePassword, type AuthFormState } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, SubmitButton } from "./form-bits";

export function ForgotPasswordForm() {
  const [state, action] = useActionState<AuthFormState, FormData>(requestPasswordReset, {});
  return (
    <form action={action} className="space-y-4" noValidate>
      {state.error ? <FormAlert>{state.error}</FormAlert> : null}
      {state.success ? <FormAlert tone="success">{state.success}</FormAlert> : null}
      <Field id="email" label="Email" type="email" autoComplete="email" required errors={state.fields?.email} />
      <SubmitButton>Send reset link</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm() {
  const [state, action] = useActionState<AuthFormState, FormData>(updatePassword, {});

  if (state.success) {
    return (
      <div className="space-y-4">
        <FormAlert tone="success">{state.success}</FormAlert>
        <Button asChild className="h-11 w-full rounded-xl">
          <Link href="/dashboard">Go to dashboard</Link>
        </Button>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4" noValidate>
      {state.error ? (
        <FormAlert>
          {state.error}{" "}
          <Link href="/forgot-password" className="font-semibold underline">
            Request a new link
          </Link>
        </FormAlert>
      ) : null}
      <Field
        id="password"
        label="New password"
        type="password"
        autoComplete="new-password"
        required
        errors={state.fields?.password}
        hint="At least 8 characters."
      />
      <Field
        id="confirmPassword"
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        required
        errors={state.fields?.confirmPassword}
      />
      <SubmitButton>Update password</SubmitButton>
    </form>
  );
}
