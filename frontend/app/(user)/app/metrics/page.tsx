"use client";

import { useRouter } from "next/navigation";
import { useWorkspace } from "../../../../lib/workspace-context";
import { MetricsDetails, ProfileForm } from "../../../components";

export default function MetricsPage() {
  const router = useRouter();
  const { account, profile, saveProfile, loadProfile, setNotice } = useWorkspace();
  if (!account) return null;

  return (
    <div className="metrics-layout">
      <ProfileForm
        key={profile?.version || 0}
        current={profile}
        account={account}
        calculator
        onSave={p => {
          saveProfile(p);
          setNotice("Đã cập nhật chỉ số.");
        }}
        onDelete={() => undefined}
        onReload={async () => {
          await loadProfile();
        }}
      />
      <MetricsDetails view={profile} openMeals={() => router.push("/app/meals")} />
    </div>
  );
}
