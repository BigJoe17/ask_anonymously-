import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Button } from "@/components/ui/button";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b-2 border-border bg-card">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo />
        <nav className="flex items-center gap-1 sm:gap-2" aria-label="Main">
          <a
            href="#how"
            className="hidden rounded-lg px-3 py-2 text-sm font-bold underline-offset-4 hover:underline md:block"
          >
            How it works
          </a>
          <a
            href="#safety"
            className="hidden rounded-lg px-3 py-2 text-sm font-bold underline-offset-4 hover:underline md:block"
          >
            Safety
          </a>
          <ThemeToggle />
          <Button asChild variant="ghost" className="hidden sm:inline-flex">
            <Link href="/login">Log in</Link>
          </Button>
          <Button asChild>
            <Link href="/signup">Get your link</Link>
          </Button>
        </nav>
      </div>
    </header>
  );
}
