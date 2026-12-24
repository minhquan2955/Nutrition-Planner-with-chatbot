"use client";

import { useRouter } from "next/navigation";
import { useWorkspace } from "../../../../lib/workspace-context";
import { ProfileForm } from "../../../components";

export default function ProfilePage() {
  const router = useRouter();
  const { account, profile, saveProfile, clearProfile, loadProfile, setNotice } = useWorkspace();
  if (!account) return null;

  return (
    <ProfileForm
      key={profile?.version || 0}
      current={profile}
      account={account}
      onSave={p => {
        const hadProfile = Boolean(profile);
        saveProfile(p);
        setNotice("Đã lưu hồ sơ.");
        if (!hadProfile) router.push("/app/dashboard");
      }}
      onDelete={() => {
        clearProfile();
        setNotice("Đã xóa hồ sơ hiện tại.");
      }}
      onReload={async () => {
        await loadProfile();
      }}
    />
  );
}
