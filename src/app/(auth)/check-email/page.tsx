import type { Metadata } from "next";
import Link from "next/link";
import { MailCheckIcon } from "lucide-react";
import { AuthCard } from "@/components/auth/auth-card";

export const metadata: Metadata = { title: "Check your email" };

export default function CheckEmailPage() {
  return (
    <AuthCard title="Check your email">
      <div className="space-y-4 text-center">
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-primary/10 text-primary">
          <MailCheckIcon className="size-8" />
        </span>
        <p className="text-sm text-muted-foreground">
          We sent you a confirmation link. Open it on this device to activate your account and claim your username.
        </p>
        <p className="text-xs text-muted-foreground">
          Didn&apos;t get it? Check your spam folder, or{" "}
          <Link href="/signup" className="font-medium text-primary hover:underline">
            try again
          </Link>
          .
        </p>
      </div>
    </AuthCard>
  );
}
