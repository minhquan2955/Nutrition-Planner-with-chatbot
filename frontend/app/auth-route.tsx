"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AuthForm } from "./auth-form";
import { useWorkspace } from "../lib/workspace-context";
import type { Account } from "../lib/api";

export function AuthRoute({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const { account, profile, loading, initialized, error, notice, ensureLoaded, login } = useWorkspace();

  useEffect(() => {
    void ensureLoaded();
  }, [ensureLoaded]);

  useEffect(() => {
    if (!initialized || loading || !account) return;
    if (account.role === "ADMIN") {
      router.replace("/admin");
    } else {
      router.replace(profile ? "/app/dashboard" : "/app/profile");
    }
  }, [account, profile, initialized, loading, router]);

  async function handleLogin(user: Account) {
    const p = await login(user);
    if (user.role === "ADMIN") {
      router.replace("/admin");
    } else {
      router.replace(p ? "/app/dashboard" : "/app/profile");
    }
  }

  return (
    <AuthForm
      initialMode={mode}
      routeLinks
      onLogin={handleLogin}
      notice={notice}
      loadError={error}
      loading={!initialized || loading || Boolean(account)}
    />
  );
}
