import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Button } from "@/components/ui/button";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40">
      <div className="glass border-b border-border/60">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <nav className="flex items-center gap-1 sm:gap-2" aria-label="Main">
            <a href="#how" className="hidden rounded-full px-3 py-2 text-sm text-muted-foreground hover:text-foreground md:block">
              How it works
            </a>
            <a href="#safety" className="hidden rounded-full px-3 py-2 text-sm text-muted-foreground hover:text-foreground md:block">
              Safety
            </a>
            <ThemeToggle />
            <Button asChild variant="ghost" className="rounded-full">
              <Link href="/login">Log in</Link>
            </Button>
            <Button asChild className="rounded-full px-4 shadow-glow">
              <Link href="/signup">Get your link</Link>
            </Button>
          </nav>
        </div>
      </div>
    </header>
  );
}
