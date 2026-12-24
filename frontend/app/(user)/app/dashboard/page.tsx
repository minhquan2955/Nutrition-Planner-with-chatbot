"use client";

import { useRouter } from "next/navigation";
import { useWorkspace } from "../../../../lib/workspace-context";
import { AccountMenu } from "../../../account-menu";
import { Dashboard } from "../../../dashboard";

export default function DashboardPage() {
  const router = useRouter();
  const { account, profile, saveProfile, setMealRange, setChatDraft, setCatalogQuery } = useWorkspace();
  if (!account) return null;

  return (
    <Dashboard
      view={profile}
      edit={() => router.push("/app/profile")}
      onSave={saveProfile}
      header={
        <div>
          <h1>Tổng quan</h1>
          <p>Kế hoạch dinh dưỡng của bạn</p>
        </div>
      }
      account={<AccountMenu name={account.displayName} />}
      openMeals={(date, dayCount = 1) => {
        setMealRange(date ? { startDate: date, dayCount } : undefined);
        router.push("/app/meals");
      }}
      openChat={draft => {
        setChatDraft(draft);
        router.push("/app/chat");
      }}
      openCatalog={query => {
        setCatalogQuery(query);
        router.push("/app/catalog");
      }}
      openMetrics={() => router.push("/app/metrics")}
    />
  );
}
