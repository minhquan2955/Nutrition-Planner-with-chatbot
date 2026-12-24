"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useWorkspace } from "../../../../lib/workspace-context";
import { ChatScreen } from "../../../chat";

export default function ChatPage() {
  const router = useRouter();
  const { chatDraft, setChatDraft } = useWorkspace();

  useEffect(() => {
    return () => setChatDraft("");
  }, [setChatDraft]);

  return <ChatScreen initialDraft={chatDraft} openProfile={() => router.push("/app/profile")} />;
}
