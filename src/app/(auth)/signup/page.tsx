import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { SignupForm } from "@/components/auth/signup-form";

export const metadata: Metadata = { title: "Create your link" };

export default function SignupPage() {
  return (
    <AuthCard
      title="Get your ASKLY link"
      description="Pick a username. That's your link: share it and start receiving messages."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-bold underline decoration-2 underline-offset-4 hover:decoration-primary">
            Log in
          </Link>
        </>
      }
    >
      <SignupForm />
    </AuthCard>
  );
}
