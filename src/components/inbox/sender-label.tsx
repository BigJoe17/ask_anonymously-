import Link from "next/link";
import { VenetianMaskIcon } from "lucide-react";
import { UserAvatar } from "@/components/shared/user-avatar";
import type { InboxMessage } from "@/lib/types";
import { cn } from "@/lib/utils";

export function SenderLabel({ message, size = "md" }: { message: InboxMessage; size?: "sm" | "md" }) {
  const avatar = size === "sm" ? "size-8" : "size-10";

  if (message.senderMode === "anonymous") {
    return (
      <div className="flex items-center gap-2.5">
        <span className={cn("bg-askly grid shrink-0 place-items-center rounded-full text-white", avatar)}>
          <VenetianMaskIcon className={size === "sm" ? "size-4" : "size-5"} />
        </span>
        <div className="leading-tight">
          <p className="text-sm font-semibold">Anonymous</p>
          <p className="text-xs text-muted-foreground">Sender hidden</p>
        </div>
      </div>
    );
  }

  if (!message.sender) {
    return (
      <div className="flex items-center gap-2.5">
        <UserAvatar name="?" className={avatar} />
        <div className="leading-tight">
          <p className="text-sm font-semibold">Deleted account</p>
          <p className="text-xs text-muted-foreground">Identified sender</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5">
      <UserAvatar name={message.sender.displayName || message.sender.username} src={message.sender.avatarUrl} className={avatar} />
      <div className="leading-tight">
        <p className="text-sm font-semibold">{message.sender.displayName || message.sender.username}</p>
        <Link
          href={`/u/${message.sender.username}`}
          onClick={(e) => e.stopPropagation()}
          className="text-xs text-primary hover:underline"
        >
          @{message.sender.username}
        </Link>
      </div>
    </div>
  );
}
