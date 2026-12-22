import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="bg-aurora flex min-h-dvh flex-col items-center justify-center gap-6 px-4 text-center">
      <Logo />
      <div>
        <p className="font-display text-6xl font-extrabold text-askly">404</p>
        <p className="mt-2 text-muted-foreground">We couldn&apos;t find that page.</p>
      </div>
      <Button asChild className="rounded-full">
        <Link href="/">Go home</Link>
      </Button>
    </div>
  );
}
