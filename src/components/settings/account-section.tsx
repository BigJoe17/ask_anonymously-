"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { signOut, updateEmail, updatePassword, type AuthFormState } from "@/app/(auth)/actions";
import { Field, FormAlert, SubmitButton } from "@/components/auth/form-bits";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { apiFetch } from "@/lib/api/client";

export function AccountSection({
  email,
  pendingEmail,
  username,
}: {
  email: string | null;
  pendingEmail: string | null;
  username: string;
}) {
  const [state, action] = useActionState<AuthFormState, FormData>(updatePassword, {});
  const [emailState, emailAction] = useActionState<AuthFormState, FormData>(updateEmail, {});
  const [confirm, setConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();

  const deleteAccount = async () => {
    setDeleting(true);
    const res = await apiFetch("/api/account", { method: "DELETE", json: { confirmUsername: confirm } });
    if (!res.ok) {
      setDeleting(false);
      toast.error(res.error.message);
      return;
    }
    router.replace("/");
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-muted-foreground">Signed in as</p>
        <p className="font-medium break-all">{email ?? "—"}</p>
        {pendingEmail && !emailState.success ? (
          <p className="mt-1 text-xs text-muted-foreground">
            Waiting for you to confirm <span className="font-medium text-foreground">{pendingEmail}</span>. Check your inbox.
          </p>
        ) : null}
      </div>

      <form action={emailAction} className="space-y-3" noValidate>
        <p className="text-sm font-semibold">Change email</p>
        {emailState.error ? <FormAlert>{emailState.error}</FormAlert> : null}
        {emailState.success ? <FormAlert tone="success">{emailState.success}</FormAlert> : null}
        <Field
          id="email"
          label="New email"
          type="email"
          autoComplete="email"
          defaultValue={emailState.values?.email}
          key={emailState.values?.email ?? "email"}
          errors={emailState.fields?.email}
          className="sm:max-w-sm"
        />
        <SubmitButton className="w-auto px-5">Send confirmation</SubmitButton>
      </form>

      <Separator />

      <form action={action} className="space-y-3" noValidate>
        <p className="text-sm font-semibold">Change password</p>
        {state.error ? <FormAlert>{state.error}</FormAlert> : null}
        {state.success ? <FormAlert tone="success">{state.success}</FormAlert> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="password" label="New password" type="password" autoComplete="new-password" errors={state.fields?.password} />
          <Field id="confirmPassword" label="Confirm password" type="password" autoComplete="new-password" errors={state.fields?.confirmPassword} />
        </div>
        <SubmitButton className="w-auto px-5">Update password</SubmitButton>
      </form>

      <Separator />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <form action={signOut}>
          <Button type="submit" variant="outline" className="rounded-full">Log out</Button>
        </form>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" className="rounded-full">Delete account</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete your account?</AlertDialogTitle>
              <AlertDialogDescription>
                This permanently deletes your profile, link, inbox, replies and blocks. It can&apos;t be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="confirm-username">
                Type <span className="font-mono font-semibold">{username}</span> to confirm
              </Label>
              <Input id="confirm-username" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" className="rounded-xl" />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
              <Button variant="destructive" disabled={confirm.trim().toLowerCase() !== username || deleting} onClick={deleteAccount}>
                {deleting ? <Loader2Icon className="size-4 animate-spin" /> : null} Delete forever
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
