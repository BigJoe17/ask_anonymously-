import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative inline-grid size-9 place-items-center rounded-[0.6rem] border-2 border-[#111] bg-primary text-white shadow-nb-sm",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" className="size-[58%]" fill="none">
        <path
          d="M4 11.5C4 7.36 7.58 4 12 4s8 3.36 8 7.5S16.42 19 12 19c-1.05 0-2.05-.18-2.96-.52L5 20l1.08-3.5A7.1 7.1 0 0 1 4 11.5Z"
          fill="#fff"
          stroke="#111"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M10.3 9.6a1.75 1.75 0 1 1 2.47 1.6c-.47.2-.77.6-.77 1.1v.3"
          stroke="#111"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="12" cy="14.6" r=".95" fill="#111" />
      </svg>
    </span>
  );
}

export function Logo({ className, href = "/" }: { className?: string; href?: string | null }) {
  const content = (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      <span className="font-display text-xl tracking-tight">ASKLY</span>
    </span>
  );
  if (!href) return content;
  return (
    <Link href={href} className="rounded-lg focus-visible:ring-3 focus-visible:ring-ring/50 outline-none" aria-label="ASKLY home">
      {content}
    </Link>
  );
}
