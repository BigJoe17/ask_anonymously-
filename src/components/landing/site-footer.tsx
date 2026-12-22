import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export function SiteFooter() {
  return (
    <footer className="border-t-2 border-border bg-card">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-xs text-sm text-muted-foreground">
            Honest questions, kind words and real talk, delivered to a private inbox only you can see.
          </p>
        </div>
        <div className="space-y-3 text-sm">
          <p className="font-display text-base">Product</p>
          <ul className="space-y-2 font-medium">
            <li><Link className="underline-offset-4 hover:underline" href="/signup">Create your link</Link></li>
            <li><Link className="underline-offset-4 hover:underline" href="/login">Log in</Link></li>
            <li><a className="underline-offset-4 hover:underline" href="#how">How it works</a></li>
          </ul>
        </div>
        <div className="space-y-3 text-sm">
          <p className="font-display text-base">Trust</p>
          <ul className="space-y-2 font-medium">
            <li><a className="underline-offset-4 hover:underline" href="#safety">Safety &amp; privacy</a></li>
            <li><a className="underline-offset-4 hover:underline" href="#safety">Reporting abuse</a></li>
          </ul>
        </div>
      </div>
      <div className="border-t-2 border-border">
        <p className="mx-auto max-w-6xl px-4 py-6 text-xs font-medium text-muted-foreground sm:px-6">
          © ASKLY. Be kind. Messages are anonymous to recipients, not untraceable: abuse can be reported and
          investigated.
        </p>
      </div>
    </footer>
  );
}
