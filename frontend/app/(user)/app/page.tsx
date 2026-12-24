"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useWorkspace } from "../../../lib/workspace-context";

export default function AppIndexPage() {
  const router = useRouter();
  const { account, profile, initialized, loading } = useWorkspace();

  useEffect(() => {
    if (!initialized || loading || !account) return;
    const hash = typeof window !== "undefined" ? window.location.hash : "";
    if (profile || hash === "#checklist") {
      router.replace(`/app/dashboard${hash}`);
    } else {
      router.replace("/app/profile");
    }
  }, [account, profile, initialized, loading, router]);

  return <p className="muted" role="status">Đang chuyển hướng…</p>;
}
