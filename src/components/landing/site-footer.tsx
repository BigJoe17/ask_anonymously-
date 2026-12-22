import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export function SiteFooter() {
  return (
    <footer className="border-t border-border/60">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-xs text-sm text-muted-foreground">
            Honest questions, kind words and real talk, delivered to a private inbox only you can see.
          </p>
        </div>
        <div className="space-y-3 text-sm">
          <p className="font-semibold">Product</p>
          <ul className="space-y-2 text-muted-foreground">
            <li><Link className="hover:text-foreground" href="/signup">Create your link</Link></li>
            <li><Link className="hover:text-foreground" href="/login">Log in</Link></li>
            <li><a className="hover:text-foreground" href="#how">How it works</a></li>
          </ul>
        </div>
        <div className="space-y-3 text-sm">
          <p className="font-semibold">Trust</p>
          <ul className="space-y-2 text-muted-foreground">
            <li><a className="hover:text-foreground" href="#safety">Safety &amp; privacy</a></li>
            <li><a className="hover:text-foreground" href="#safety">Reporting abuse</a></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border/60">
        <p className="mx-auto max-w-6xl px-4 py-6 text-xs text-muted-foreground sm:px-6">
          © ASKLY. Be kind. Messages are anonymous to recipients, not untraceable: abuse
          can be reported and investigated.
        </p>
      </div>
    </footer>
  );
}
