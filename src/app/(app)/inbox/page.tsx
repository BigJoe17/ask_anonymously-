import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app/page-header";
import { InboxClient } from "@/components/inbox/inbox-client";
import { MessageCardSkeleton } from "@/components/inbox/message-card";
import { requireViewer } from "@/lib/auth/session";
import { listInbox } from "@/lib/services/inbox";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Inbox" };

export default function InboxPage() {
  return (
    <>
      <PageHeader title="Inbox" description="Only you can see these. Tap a message to read and reply." />
      <Suspense
        fallback={
          <div className="grid gap-3" aria-busy="true" aria-label="Loading messages">
            {Array.from({ length: 4 }, (_, i) => <MessageCardSkeleton key={i} />)}
          </div>
        }
      >
        <Inbox />
      </Suspense>
    </>
  );
}

async function Inbox() {
  const viewer = await requireViewer("/inbox");
  const supabase = await createClient();
  const initial = await listInbox(supabase, viewer.id, { limit: 20 });
  return <InboxClient initial={initial} username={viewer.profile.username} showAnswers={viewer.profile.show_answers} />;
}
