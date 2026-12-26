"use client";
import Image from "next/image";
import { useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { api, ApiError, type Account, type Profile, type ProfileView } from "../lib/api";

export function Notice({ error }: { error: unknown }) {
  if (!error) return null;
  return <div className="notice error" role="alert"><strong>{error instanceof Error ? error.message : "Đã xảy ra lỗi. Vui lòng thử lại."}</strong>
    {error instanceof ApiError && error.traceId && <small>Mã tra cứu: {error.traceId}</small>}</div>;
}
export function Field({ name, label, errors, children, hint }: { name: string; label: string; errors?: Record<string, string>; children: ReactNode; hint?: string }) {
  return <div className="field"><label htmlFor={name}>{label}</label>{children}{hint && <small id={`${name}-hint`}>{hint}</small>}
    {errors?.[name] && <span className="field-error" id={`${name}-error`}>{errors[name]}</span>}</div>;
}
export function Icon({ name }: { name: string }) {
  return <span className="stitch-icon" aria-hidden="true">{name}</span>;
}

export function BellIcon() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M6 10a6 6 0 0 1 12 0v4l2 3H4l2-3zM10 20a2 2 0 0 0 4 0M12 2v2" />
  </svg>;
}

export function BotAvatar({ size = 48 }: { size?: number }) {
  return <Image className="assistant-avatar" src="/image.png" alt="" width={size} height={size} />;
}

export function UserAvatar({ name, avatarUrl }: { name: string; avatarUrl?: string | null }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = !!avatarUrl && failedUrl !== avatarUrl;
  return <span className="avatar" aria-hidden="true">
    {showImage
      // eslint-disable-next-line @next/next/no-img-element
      ? <img src={avatarUrl} alt="" onError={() => setFailedUrl(avatarUrl)} />
      : name.slice(0, 1).toUpperCase()}
  </span>;
}

export function FoodPlaceholder({ icon = "rice_bowl" }: { icon?: string }) {
  return <div className="food-placeholder" role="img" aria-label="Chưa có ảnh món ăn"><Icon name={icon} /></div>;
}

export const goals: Record<string, string> = {
  MAINTAIN: "Duy trì cân nặng", LOSE: "Giảm cân", GAIN: "Tăng cân", MUSCLE: "Tăng cơ",
};

export function ProfileForm({ current, account, onSave, onDelete, onReload, onAccountChange, calculator = false }: {
  current: ProfileView | null; account: Account; onSave: (p: ProfileView) => void;
  onDelete: () => void; onReload: () => Promise<void>; onAccountChange?: (account: Account) => void; calculator?: boolean;
}) {
  const p = current?.profile;
  const birthDate = p?.birthDate ?? account.birthDate;
  const [goal, setGoal] = useState(p?.goal || "MAINTAIN");
  const [heightDraft, setHeightDraft] = useState(p?.heightCm != null ? String(p.heightCm) : "");
  const [weightDraft, setWeightDraft] = useState(p?.weightKg != null ? String(p.weightKg) : "");
  const [targetWeightDraft, setTargetWeightDraft] = useState(p?.targetWeightKg != null ? String(p.targetWeightKg) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<unknown>(null);
  const avatarInput = useRef<HTMLInputElement>(null);
  async function uploadAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setAvatarError(new ApiError(400, "AVATAR_TOO_LARGE", "Ảnh đại diện vượt quá 2 MB. Vui lòng chọn ảnh nhỏ hơn."));
      return;
    }
    setAvatarBusy(true);
    setAvatarError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const updated = await api<Account>("/me/avatar", "POST", form);
      onAccountChange?.(updated);
    } catch (e) {
      setAvatarError(e);
    } finally {
      setAvatarBusy(false);
    }
  }
  async function removeAvatar() {
    setAvatarBusy(true);
    setAvatarError(null);
    try {
      const updated = await api<Account>("/me/avatar", "DELETE");
      onAccountChange?.(updated);
    } catch (e) {
      setAvatarError(e);
    } finally {
      setAvatarBusy(false);
    }
  }
  const errors = error instanceof ApiError ? error.fieldErrors : {};
  const invalid = (name: string) => ({ "aria-invalid": !!errors[name], "aria-describedby": errors[name] ? `${name}-error` : undefined });
  const isMaintain = goal === "MAINTAIN";
  const parsedTarget = Number(isMaintain ? weightDraft : targetWeightDraft);
  const parsedHeight = Number(heightDraft);
  const targetBmiPreview = parsedTarget > 0 && parsedHeight > 0 ? parsedTarget / ((parsedHeight / 100) ** 2) : null;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(null);
    const d = new FormData(event.currentTarget);
    const str = (key: string) => String(d.get(key) || "");
    const weightVal = Number(d.get("weightKg"));
    const goalVal = str("goal");
    const targetVal = goalVal === "MAINTAIN" ? weightVal : Number(d.get("targetWeightKg"));
    const payload: Profile = {
      expectedVersion: current?.version || 0, birthDate: str("birthDate"), sexForFormula: str("sexForFormula"),
      heightCm: Number(d.get("heightCm")), weightKg: weightVal, activityLevel: str("activityLevel"),
      goal: goalVal, targetWeightKg: Number.isFinite(targetVal) && targetVal > 0 ? targetVal : null,
    };
    try { onSave(await api<ProfileView>("/me/profile", "PUT", payload)); }
    catch (e) { setError(e); } finally { setBusy(false); }
  }
  async function deleteProfile() {
    if (!current || !window.confirm("Xóa hồ sơ hiện tại? Các phiên bản đã lưu vẫn được giữ trong lịch sử.")) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/me/profile?expectedVersion=${current.version}`, "DELETE");
      onDelete();
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  return <div className={calculator ? "calculator-form" : "profile-layout"}>
    {!calculator &&
    <aside className="profile-summary">
      <section className="panel profile-identity" aria-labelledby="account-info-heading">
        <div className="profile-identity-header">
          <button type="button" className="avatar-trigger" onClick={() => avatarInput.current?.click()}
            disabled={avatarBusy} title="Đổi ảnh đại diện" aria-label="Đổi ảnh đại diện">
            <UserAvatar name={account.displayName} avatarUrl={account.avatarUrl} />
          </button>
          <div>
            <h2 id="account-info-heading">Thông tin tài khoản</h2>
            <div className="avatar-actions">
              <button type="button" className="text-button" disabled={avatarBusy} onClick={() => avatarInput.current?.click()}>
                {avatarBusy ? "Đang tải ảnh…" : account.avatarUrl ? "Đổi ảnh đại diện" : "Tải ảnh đại diện"}
              </button>
              {account.avatarUrl && (
                <button type="button" className="text-button danger-text" disabled={avatarBusy} onClick={() => void removeAvatar()}>
                  Xóa ảnh
                </button>
              )}
            </div>
          </div>
          <input ref={avatarInput} type="file" accept="image/png,image/jpeg,image/webp" hidden
            aria-label="Chọn tệp ảnh đại diện" onChange={uploadAvatar} />
        </div>
        <Notice error={avatarError} />
        <dl>
          <div><dt>Tên người dùng</dt><dd>{account.displayName}</dd></div>
          <div><dt>Ngày sinh</dt><dd>{birthDate ? <time dateTime={birthDate}>{birthDate.split("-").reverse().join("/")}</time> : "Chưa cập nhật"}</dd></div>
          <div><dt>Email đăng nhập</dt><dd>{account.email}</dd></div>
        </dl>
      </section>
      <section className="panel profile-current">
        <h2>Chỉ số hiện tại</h2>
        {current?.metrics ? <dl>
          <div><dt>BMI</dt><dd>{fmt(current.metrics.bmi, 2)} kg/m²</dd></div>
          <div><dt>TDEE ước tính</dt><dd>{fmt(current.metrics.tdee)} kcal/ngày</dd></div>
          <div><dt>Nước</dt><dd>{fmt(current.metrics.waterMl / 1000, 1)} lít/ngày</dd></div>
        </dl> : <p className="muted">{current && !current.adult ? "Chỉ số được tính cho người từ 18 tuổi." : "Chưa có kết quả tính."}</p>}
      </section>
    </aside>}
    <form onSubmit={submit} className="profile-form"><Notice error={error} />
      {error instanceof ApiError && error.code === "PROFILE_CONFLICT" && <button type="button" className="secondary" onClick={async () => { try { await onReload(); setError(null); } catch (e) { setError(e); } }}>Tải lại hồ sơ</button>}
      <section className="panel"><div className="section-title"><span className="icon-well"><Icon name={calculator ? "monitoring" : "person"} /></span><div><h2>{calculator ? "Thông số cơ thể" : "Hồ sơ dinh dưỡng"}</h2><p>Chỉ số được tính từ thông tin bạn tự khai báo.</p></div></div>
        <div className="form-grid">
          <Field name="birthDate" label="Ngày sinh" errors={errors}><input {...invalid("birthDate")} id="birthDate" name="birthDate" type="date" defaultValue={birthDate ?? undefined} required /></Field>
          <fieldset className="field formula-field" aria-describedby="formula-hint">
            <legend>Giới tính</legend>
            <div className="formula-options">
              <label><input type="radio" name="sexForFormula" value="MALE" defaultChecked={(p?.sexForFormula ?? "MALE") === "MALE"} /><span>Nam</span></label>
              <label><input type="radio" name="sexForFormula" value="FEMALE" defaultChecked={p?.sexForFormula === "FEMALE"} /><span>Nữ</span></label>
            </div>
            <small id="formula-hint">Dùng để ước tính nhu cầu năng lượng cơ bản (BMR).</small>
          </fieldset>
          <Field name="heightCm" label="Chiều cao (cm)" errors={errors}><input {...invalid("heightCm")} id="heightCm" name="heightCm" type="number" min="0.001" max="300" step="0.001" required value={heightDraft} onChange={e => setHeightDraft(e.target.value)} placeholder="Ví dụ: 175" /></Field>
          <Field name="weightKg" label="Cân nặng (kg)" errors={errors}><input {...invalid("weightKg")} id="weightKg" name="weightKg" type="number" min="0.001" max="500" step="0.001" required value={weightDraft} onChange={e => setWeightDraft(e.target.value)} placeholder="Ví dụ: 70" /></Field>
          <Field name="activityLevel" label="Mức độ vận động" errors={errors}><select id="activityLevel" name="activityLevel" defaultValue={p?.activityLevel || "SEDENTARY"}><option value="SEDENTARY">Ít vận động (chủ yếu ngồi văn phòng)</option><option value="LIGHT">Nhẹ (tập 1–3 buổi/tuần)</option><option value="MODERATE">Vừa (tập 3–5 buổi/tuần)</option><option value="ACTIVE">Nhiều (tập 6–7 buổi/tuần)</option><option value="VERY_ACTIVE">Rất nhiều (lao động nặng / tập 2 buổi/ngày)</option></select></Field>
          <Field name="goal" label="Mục tiêu" errors={errors}><select id="goal" name="goal" value={goal} onChange={e => {
            const nextGoal = e.target.value;
            setGoal(nextGoal);
            if (nextGoal === "MAINTAIN") setTargetWeightDraft(weightDraft);
          }}><option value="MAINTAIN">Duy trì cân nặng</option><option value="LOSE">Giảm cân</option><option value="GAIN">Tăng cân</option><option value="MUSCLE">Tăng cơ</option></select></Field>
          <Field name="targetWeightKg" label="Cân nặng mục tiêu (kg)" errors={errors}
            hint={isMaintain
              ? "Tự động bằng cân nặng hiện tại khi chọn Duy trì cân nặng."
              : targetBmiPreview != null && targetBmiPreview < 18.5
                ? `Lưu ý: BMI ở mốc này khoảng ${fmt(targetBmiPreview, 1)} (< 18,5 · thiếu cân). Bạn nên cân nhắc mốc an toàn hơn.`
                : goal === "LOSE" ? "Nhập cân nặng nhỏ hơn cân hiện tại."
                  : goal === "GAIN" ? "Nhập cân nặng lớn hơn cân hiện tại."
                    : "Nhập cân nặng lớn hơn hoặc bằng cân hiện tại."}>
            <input {...invalid("targetWeightKg")} id="targetWeightKg" name="targetWeightKg" type="number"
              min="0.001" max="500" step="0.001" required={!isMaintain} readOnly={isMaintain}
              value={isMaintain ? weightDraft : targetWeightDraft}
              onChange={e => setTargetWeightDraft(e.target.value)}
              placeholder={goal === "LOSE" ? "Ví dụ: 65" : "Ví dụ: 75"} />
          </Field>
        </div>
        <div className="form-actions">
          {current && !calculator && <button type="button" className="secondary" onClick={deleteProfile} disabled={busy}>Xóa hồ sơ hiện tại</button>}
          <button className="primary" disabled={busy}>{calculator ? "Tính BMI & TDEE" : "Lưu hồ sơ và tính chỉ số"}<Icon name="arrow_forward" /></button>
        </div>
      </section>
    </form></div>;
}

const fmt = (n: number, digits = 0) => n.toLocaleString("vi-VN", { maximumFractionDigits: digits });

export type WeightGoalSummary = {
  currentKg: number;
  targetKg: number;
  remainingKg: number;
  goal: string;
  reached: boolean;
  estimatedWeeks: number | null;
  targetBmi: number | null;
  underweightWarning: boolean;
};

export function weightGoalSummary(view: ProfileView | null): WeightGoalSummary | null {
  const p = view?.profile;
  if (!p || p.targetWeightKg == null || p.targetWeightKg <= 0) return null;
  const currentKg = p.weightKg;
  const targetKg = p.targetWeightKg;
  const remainingKg = Math.abs(targetKg - currentKg);
  const reached = p.goal === "MAINTAIN"
    ? remainingKg <= 0.5
    : p.goal === "LOSE"
      ? currentKg <= targetKg
      : currentKg >= targetKg;
  const dailyDelta = view?.metrics ? Math.abs(view.metrics.tdee - view.metrics.targetKcal) : 0;
  const estimatedWeeks = !reached && remainingKg > 0 && dailyDelta >= 50
    ? Math.max(1, Math.round((remainingKg * 7700) / (dailyDelta * 7)))
    : null;
  const targetBmi = p.heightCm > 0 ? targetKg / ((p.heightCm / 100) ** 2) : null;
  return {
    currentKg,
    targetKg,
    remainingKg,
    goal: p.goal,
    reached,
    estimatedWeeks,
    targetBmi,
    underweightWarning: targetBmi != null && targetBmi < 18.5,
  };
}

export function MetricsDetails({ view, openMeals }: { view: ProfileView | null; openMeals: () => void }) {
  const metrics = view?.metrics;
  const profile = view?.profile;
  const goalInfo = weightGoalSummary(view);
  return <div className="metrics-results">
    <section className="panel analysis-card">
      <div className="panel-heading"><h2><Icon name="monitoring" /> Kết quả phân tích cơ thể</h2><span className="pill">Ước tính</span></div>
      <div className="analysis-grid">
        <div><Icon name="monitor_weight" /><h3>Chỉ số BMI</h3><strong>{metrics ? fmt(metrics.bmi, 2) : "—"}</strong>
          <small>{profile ? <><span>{fmt(profile.heightCm, 1)} cm</span> · {fmt(profile.weightKg, 1)} kg</> : "Chưa có số đo"}</small></div>
        <div><Icon name="local_fire_department" /><h3>TDEE hàng ngày</h3><strong>{metrics ? fmt(metrics.tdee) : "—"}</strong>
          <small>{metrics ? `REE/RMR · ${fmt(metrics.estimatedBmr)} kcal/ngày` : "kcal/ngày"}</small></div>
        <div><Icon name="water_drop" /><h3>Nước ước tính</h3><strong>{metrics ? fmt(metrics.waterMl / 1000, 1) : "—"}</strong><small>lít/ngày</small></div>
      </div>
      {!metrics && <p className="muted">{view && !view.adult ? "Công thức hiện tại áp dụng cho người từ 18 tuổi." : "Nhập thông số cơ thể để tính kết quả."}</p>}
    </section>
    <section className="panel">
      <div className="panel-heading"><h2><Icon name="local_fire_department" /> Mức calo theo mục tiêu</h2>
        <button className="secondary" onClick={openMeals} disabled={!metrics}>Tạo thực đơn với AI</button>
      </div>
      <div className="analysis-grid nutrition-goals">
        {Object.entries(goals).map(([key, label]) => <div key={key} data-selected={key === profile?.goal}>
          <h3>{label}</h3><strong>{key === profile?.goal && metrics ? `${fmt(metrics.targetKcal)} kcal` : "—"}</strong>
          <small>{key === profile?.goal ? "Mục tiêu hiện tại" : "Chọn mục tiêu để tính"}</small>
        </div>)}
      </div>
      {metrics && <dl className="analysis-macros">
        <div><dt>Protein</dt><dd>{fmt(metrics.proteinG, 1)} g</dd></div>
        <div><dt>Carb</dt><dd>{fmt(metrics.carbohydrateG, 1)} g</dd></div>
        <div><dt>Chất béo</dt><dd>{fmt(metrics.fatG, 1)} g</dd></div>
      </dl>}
      {goalInfo && (
        <div className="weight-goal-banner" data-reached={goalInfo.reached}>
          <div className="weight-goal-head">
            <span><Icon name="monitor_weight" />Lộ trình cân nặng mục tiêu</span>
            <strong>{fmt(goalInfo.currentKg, 1)} kg → {fmt(goalInfo.targetKg, 1)} kg</strong>
          </div>
          {goalInfo.goal === "MAINTAIN" ? (
            <p>Đang duy trì quanh mốc <b>{fmt(goalInfo.targetKg, 1)} kg</b>.</p>
          ) : goalInfo.reached ? (
            <p>Chúc mừng! Bạn đã chạm mốc mục tiêu <b>{fmt(goalInfo.targetKg, 1)} kg</b> — có thể chuyển sang chế độ <b>Duy trì cân nặng</b>.</p>
          ) : (
            <p>
              Còn <b>{fmt(goalInfo.remainingKg, 1)} kg</b>
              {goalInfo.estimatedWeeks != null && <> · Ước tính khoảng <b>{goalInfo.estimatedWeeks} tuần</b> nếu duy trì đều mức calo mục tiêu (1 kg ≈ 7.700 kcal)</>}.
            </p>
          )}
          {goalInfo.underweightWarning && goalInfo.targetBmi != null && (
            <small>Lưu ý an toàn: BMI ở cân nặng mục tiêu là {fmt(goalInfo.targetBmi, 1)} (&lt; 18,5 · thiếu cân).</small>
          )}
        </div>
      )}
    </section>
    {metrics && <section className="source-panel"><span className="source-mark" aria-hidden="true">i</span>
      <div><h2>Nguồn và cách tính</h2><p>Năng lượng nghỉ ước tính theo công thức
        {" "}<a href="https://pubmed.ncbi.nlm.nih.gov/2305711/" target="_blank" rel="noreferrer">Mifflin–St Jeor (1990) ↗</a>.
        Hệ số vận động, kcal mục tiêu, phân bổ macro và lượng nước là mức ước tính tham khảo.</p>
        {view.ruleVersion && <small>Quy tắc {view.ruleVersion} · Hồ sơ v{view.version}</small>}
      </div>
    </section>}
  </div>;
}


type AccountDetails = { account: Account; profile: ProfileView | null };

export function AccountDetailsForm({ account, profile, onSaved, onReload }: {
  account: Account;
  profile: ProfileView | null;
  onSaved: (details: AccountDetails) => void;
  onReload: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const birthDate = profile?.profile.birthDate ?? account.birthDate;
  const fields = error instanceof ApiError ? error.fieldErrors : {};
  const invalid = (name: string) => ({ "aria-invalid": !!fields[name], "aria-describedby": fields[name] ? `${name}-error` : undefined });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const date = data.get("birthDate");
      onSaved(await api<AccountDetails>("/auth/me", "PUT", {
        displayName: data.get("displayName"),
        birthDate: date && date !== birthDate ? date : null,
        expectedProfileVersion: profile?.version ?? 0,
      }));
    } catch (e) { setError(e); } finally { setBusy(false); }
  }

  return <form className="panel" onSubmit={submit} aria-labelledby="account-details-heading" aria-busy={busy}>
    <div className="section-title"><span className="icon-well"><Icon name="person" /></span>
      <div><h2 id="account-details-heading">Thông tin tài khoản</h2><p>Email đăng nhập · {account.email}</p></div>
    </div>
    <Notice error={error} />
    <Field name="displayName" label="Tên hiển thị" errors={fields}>
      <input {...invalid("displayName")} id="displayName" name="displayName" defaultValue={account.displayName} autoComplete="name" required maxLength={100} />
    </Field>
    <Field name="birthDate" label="Ngày sinh" errors={fields}>
      <input {...invalid("birthDate")} id="birthDate" name="birthDate" type="date" defaultValue={birthDate ?? undefined} autoComplete="bday" required={!!birthDate} />
    </Field>
    {error instanceof ApiError && error.code === "PROFILE_CONFLICT" && <button type="button" className="secondary" onClick={async () => {
      setBusy(true);
      try { await onReload(); setError(null); } catch (e) { setError(e); } finally { setBusy(false); }
    }} disabled={busy}>Tải lại thông tin</button>}
    <button className="primary" disabled={busy}>{busy ? "Đang lưu…" : "Lưu thông tin tài khoản"}</button>
  </form>;
}

export function PasswordForm({ onChanged }: { onChanged: () => void }) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null);
  const fields = error instanceof ApiError ? error.fieldErrors : {};
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(null); const d = new FormData(event.currentTarget);
    if (d.get("newPassword") !== d.get("confirm")) { setError(new Error("Mật khẩu nhập lại chưa khớp.")); return; }
    setBusy(true);
    try { await api("/auth/change-password", "POST", { currentPassword: d.get("currentPassword"), newPassword: d.get("newPassword") }); onChanged(); }
    catch (e) { setError(e); } finally { setBusy(false); }
  }
  return <form className="panel password-panel" onSubmit={submit} aria-labelledby="password-heading">
    <div className="section-title"><span className="icon-well"><Icon name="lock" /></span><div>
      <h2 id="password-heading">Đổi mật khẩu</h2><p>Đổi mật khẩu sẽ đăng xuất tất cả phiên đang mở.</p>
    </div></div>
    <Notice error={error} />
    <Field name="currentPassword" label="Mật khẩu hiện tại" errors={fields}><input id="currentPassword" name="currentPassword" type="password" required autoComplete="current-password" maxLength={72} /></Field>
    <Field name="newPassword" label="Mật khẩu mới" errors={fields} hint="Mật khẩu cần tối thiểu 12 ký tự."><input id="newPassword" name="newPassword" type="password" required autoComplete="new-password" minLength={12} maxLength={72} /></Field>
    <Field name="confirm" label="Nhập lại mật khẩu mới"><input id="confirm" name="confirm" type="password" required autoComplete="new-password" minLength={12} maxLength={72} /></Field>
    <button className="primary" disabled={busy}>{busy ? "Đang đổi…" : "Đổi mật khẩu"}</button></form>;
}
