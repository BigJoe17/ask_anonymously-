import Link from "next/link";
import { SearchXIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ProfileNotFound() {
  return (
    <div className="flex flex-col items-center py-20 text-center">
      <SearchXIcon className="size-10 text-muted-foreground" />
      <h1 className="font-display mt-4 text-2xl font-bold">No one here yet</h1>
      <p className="mt-1 text-sm text-muted-foreground">This link doesn&apos;t belong to anyone. Maybe it could be yours?</p>
      <Button asChild className="mt-6 rounded-full shadow-glow">
        <Link href="/signup">Claim a username</Link>
      </Button>
    </div>
  );
}
