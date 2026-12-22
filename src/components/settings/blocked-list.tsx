"use client";

import { useEffect, useState } from "react";
import { BanIcon, Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api/client";
import { timeAgo } from "@/lib/format";

type Block = { id: string; label: string; isAccount: boolean; createdAt: string };

export function BlockedList() {
  const [blocks, setBlocks] = useState<Block[] | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<Block[]>("/api/blocks").then((res) => setBlocks(res.ok ? res.data : []));
  }, []);

  const unblock = async (id: string) => {
    setRemoving(id);
    const res = await apiFetch(`/api/blocks/${id}`, { method: "DELETE" });
    setRemoving(null);
    if (!res.ok) return toast.error(res.error.message);
    setBlocks((prev) => prev?.filter((b) => b.id !== id) ?? null);
    toast.success("Unblocked");
  };

  if (blocks === null) return <div className="space-y-2"><Skeleton className="h-12 w-full rounded-xl" /><Skeleton className="h-12 w-full rounded-xl" /></div>;
  if (blocks.length === 0) return <p className="text-sm text-muted-foreground">You haven&apos;t blocked anyone. Block a sender from any message in your inbox.</p>;

  return (
    <ul className="space-y-2">
      {blocks.map((b) => (
        <li key={b.id} className="flex items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5">
          <BanIcon className="size-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{b.label || (b.isAccount ? "Account" : "Anonymous sender")}</p>
            <p className="text-xs text-muted-foreground" suppressHydrationWarning>Blocked {timeAgo(b.createdAt)}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => unblock(b.id)} disabled={removing === b.id}>
            {removing === b.id ? <Loader2Icon className="size-4 animate-spin" /> : null} Unblock
          </Button>
        </li>
      ))}
    </ul>
  );
}
