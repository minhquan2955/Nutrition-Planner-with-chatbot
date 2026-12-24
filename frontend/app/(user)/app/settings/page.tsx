"use client";

import { useRouter } from "next/navigation";
import { api, type Account } from "../../../../lib/api";
import { useWorkspace } from "../../../../lib/workspace-context";
import { ChecklistReminderSettings } from "../../../checklist-settings";
import { AccountDetailsForm, PasswordForm } from "../../../components";

export default function SettingsPage() {
  const router = useRouter();
  const { account, profile, setAccount, setProfile, loadProfile, setNotice, signedOut } = useWorkspace();
  if (!account) return null;

  return (
    <div className="account-settings">
      <AccountDetailsForm
        key={JSON.stringify([account.displayName, account.birthDate, profile?.version])}
        account={account}
        profile={profile}
        onSaved={details => {
          setAccount(details.account);
          setProfile(details.profile);
          setNotice("Đã lưu thông tin tài khoản.");
        }}
        onReload={async () => {
          const [user, p] = await Promise.all([api<Account>("/auth/me"), loadProfile()]);
          setAccount(user);
          setProfile(p);
        }}
      />
      <PasswordForm
        onChanged={() => {
          signedOut("Đã đổi mật khẩu và đăng xuất tất cả phiên. Vui lòng đăng nhập lại.");
          router.replace("/login");
        }}
      />
      <ChecklistReminderSettings />
    </div>
  );
}
