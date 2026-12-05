"use client";
import { useState, type FormEvent, type ReactNode } from "react";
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
export function Brand() {
  return <div className="brand"><span className="brand-icon" aria-hidden="true" />NutriPlan</div>;
}

export function Icon({ name }: { name: string }) {
  return <span className="stitch-icon" aria-hidden="true">{name}</span>;
}

export function FoodPlaceholder({ icon = "rice_bowl" }: { icon?: string }) {
  return <div className="food-placeholder" role="img" aria-label="Chưa có ảnh món ăn"><Icon name={icon} /></div>;
}

function PasswordInput({ name, registering, invalid }: {
  name: string;
  registering: boolean;
  invalid: { "aria-invalid": boolean; "aria-describedby": string | undefined };
}) {
  const [visible, setVisible] = useState(false);
  return <div className="password-input">
    <span className="auth-field-symbol"><Icon name="lock" /></span>
    <input {...invalid} id={name} name={name} type={visible ? "text" : "password"}
      placeholder={name === "confirmPassword" ? "Nhập lại mật khẩu" : registering ? "Nhập mật khẩu" : "Mật khẩu"}
      autoComplete={registering ? "new-password" : "current-password"} required
      minLength={name === "password" && registering ? 12 : undefined} maxLength={72} />
    <button type="button" className="text-button"
      aria-label={name === "confirmPassword" ? "Hiện xác nhận mật khẩu" : "Hiện mật khẩu"}
      aria-pressed={visible} onClick={() => setVisible(value => !value)}><Icon name={visible ? "visibility_off" : "visibility"} /></button>
  </div>;
}

export function AuthForm({ onLogin, notice, loadError }: {
  onLogin: (account: Account) => Promise<void>;
  notice: string;
  loadError: unknown;
}) {
  const [registering, setRegistering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [confirmationError, setConfirmationError] = useState("");
  const fields: Record<string, string> = { ...(error instanceof ApiError ? error.fieldErrors : {}), confirmPassword: confirmationError };
  const invalid = (name: keyof typeof fields, hint?: string) => ({
    "aria-invalid": Boolean(fields[name]),
    "aria-describedby": [hint, fields[name] ? name + "-error" : undefined].filter(Boolean).join(" ") || undefined,
  });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setConfirmationError("");
    const data = new FormData(event.currentTarget);
    const credentials = { email: String(data.get("email")), password: String(data.get("password")) };
    if (registering && data.get("confirmPassword") !== credentials.password) {
      setConfirmationError("Mật khẩu nhập lại chưa khớp.");
      event.currentTarget.querySelector<HTMLInputElement>("#confirmPassword")?.focus();
      return;
    }
    setBusy(true);
    try {
      if (registering) {
        await api("/auth/register", "POST", { ...credentials, displayName: data.get("displayName") });
        setRegistering(false);
      }
      await onLogin(await api<Account>("/auth/login", "POST", credentials));
    } catch (e) { setError(e); } finally { setBusy(false); }
  }

  return <main className={registering ? "auth-layout auth-register" : "auth-layout"}>
    <div className="auth-intro">{registering && <><Brand /><div className="auth-intro-copy">
      <p className="auth-intro-title">Tạo tài khoản<br /> NutriPlan</p>
      <p>Bắt đầu hành trình xây dựng thói quen ăn uống lành mạnh, phù hợp với bạn.</p>
    </div></>}</div>
    <div className="auth-area">
      <section className="auth-card" aria-labelledby="auth-title">
        <Brand />
        <h1 id="auth-title">{registering ? "Đăng ký tài khoản" : "Đăng nhập"}</h1>
        {registering && <p className="signup-description">Tạo tài khoản để sử dụng các tính năng tư vấn dinh dưỡng cá nhân hóa của NutriPlan.</p>}
        {notice && <div className="notice" role="status">{notice}</div>}
        <Notice error={error ?? loadError} />
        <form onSubmit={submit} aria-busy={busy}>
          {registering && <Field name="displayName" label="Họ và tên" errors={fields}>
            <div className="auth-field-input"><span className="auth-field-symbol"><Icon name="person" /></span>
              <input {...invalid("displayName")} id="displayName" name="displayName" placeholder="Nhập họ và tên" autoComplete="name" required maxLength={100} />
            </div>
          </Field>}
          <Field name="email" label="Email" errors={fields}>
            <div className="auth-field-input"><span className="auth-field-symbol"><Icon name="mail" /></span>
              <input {...invalid("email")} id="email" name="email" type="email" placeholder={registering ? "Nhập email" : "Email"} autoComplete="email" required maxLength={255} />
            </div>
          </Field>
          <Field name="password" label="Mật khẩu" errors={fields}
            hint={registering ? "Ít nhất 12 ký tự, tối đa 72 byte UTF-8." : undefined}>
            <PasswordInput key={String(registering)} name="password" registering={registering}
              invalid={invalid("password", registering ? "password-hint" : undefined)} />
          </Field>
          {registering && <Field name="confirmPassword" label="Xác nhận mật khẩu" errors={fields}>
            <PasswordInput name="confirmPassword" registering invalid={invalid("confirmPassword")} />
          </Field>}
          <button className="primary full" disabled={busy}>
            {busy ? "Đang xử lý…" : registering ? "Đăng ký" : "Đăng nhập"}
          </button>
        </form>
        <p className="auth-switch">
          {registering ? "Đã có tài khoản?" : "Chưa có tài khoản?"}{" "}
          <button className="text-button" type="button" disabled={busy} onClick={() => {
            setRegistering(value => !value);
            setError(null);
            setConfirmationError("");
          }}>{registering ? "Đăng nhập" : "Đăng ký"}</button>
        </p>
      </section>
    </div>
  </main>;
}


export const goals: Record<string, string> = {
  MAINTAIN: "Duy trì cân nặng", LOSE: "Giảm cân", GAIN: "Tăng cân", MUSCLE: "Tăng cơ",
};

export function ProfileForm({ current, account, onSave, onDelete, onReload, calculator = false }: {
  current: ProfileView | null; account: Account; onSave: (p: ProfileView) => void;
  onDelete: () => void; onReload: () => Promise<void>; calculator?: boolean;
}) {
  const p = current?.profile;
  const birthDate = p?.birthDate ?? account.birthDate;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const errors = error instanceof ApiError ? error.fieldErrors : {};
  const invalid = (name: string) => ({ "aria-invalid": !!errors[name], "aria-describedby": errors[name] ? `${name}-error` : undefined });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(null);
    const d = new FormData(event.currentTarget);
    const str = (key: string) => String(d.get(key) || "");
    const payload: Profile = {
      expectedVersion: current?.version || 0, birthDate: str("birthDate"), sexForFormula: str("sexForFormula"),
      heightCm: Number(d.get("heightCm")), weightKg: Number(d.get("weightKg")), activityLevel: str("activityLevel"), goal: str("goal"),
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
          <span className="avatar" aria-hidden="true">{account.displayName.slice(0, 1).toUpperCase()}</span>
          <h2 id="account-info-heading">Thông tin tài khoản</h2>
        </div>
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
            <legend>Nhóm dùng cho công thức</legend>
            <div className="formula-options">
              <label><input type="radio" name="sexForFormula" value="MALE" defaultChecked={(p?.sexForFormula ?? "MALE") === "MALE"} /><span>Nam (+5)</span></label>
              <label><input type="radio" name="sexForFormula" value="FEMALE" defaultChecked={p?.sexForFormula === "FEMALE"} /><span>Nữ (−161)</span></label>
            </div>
            <small id="formula-hint">Hệ số của công thức Mifflin–St Jeor.</small>
          </fieldset>
          <Field name="heightCm" label="Chiều cao (cm)" errors={errors}><input {...invalid("heightCm")} id="heightCm" name="heightCm" type="number" min="0.001" max="300" step="0.001" required defaultValue={p?.heightCm} placeholder="Ví dụ: 175" /></Field>
          <Field name="weightKg" label="Cân nặng (kg)" errors={errors}><input {...invalid("weightKg")} id="weightKg" name="weightKg" type="number" min="0.001" max="500" step="0.001" required defaultValue={p?.weightKg} placeholder="Ví dụ: 70" /></Field>
          <Field name="activityLevel" label="Mức độ vận động" errors={errors}><select id="activityLevel" name="activityLevel" defaultValue={p?.activityLevel || "SEDENTARY"}><option value="SEDENTARY">Ít vận động · 1,2</option><option value="LIGHT">Nhẹ, 1–3 buổi/tuần · 1,375</option><option value="MODERATE">Vừa, 3–5 buổi/tuần · 1,55</option><option value="ACTIVE">Nhiều, 6–7 buổi/tuần · 1,725</option><option value="VERY_ACTIVE">Rất nhiều, lao động nặng · 1,9</option></select></Field>
          <Field name="goal" label="Mục tiêu" errors={errors}><select id="goal" name="goal" defaultValue={p?.goal || "MAINTAIN"}><option value="MAINTAIN">Duy trì cân nặng</option><option value="LOSE">Giảm cân</option><option value="GAIN">Tăng cân</option><option value="MUSCLE">Tăng cơ</option></select></Field>
        </div>
        <div className="form-actions">
          {current && !calculator && <button type="button" className="secondary" onClick={deleteProfile} disabled={busy}>Xóa hồ sơ hiện tại</button>}
          <button className="primary" disabled={busy}>{calculator ? "Tính BMI & TDEE" : "Lưu hồ sơ và tính chỉ số"}<Icon name="arrow_forward" /></button>
        </div>
      </section>
      {!calculator && <>
        <section className="panel profile-preferences">
          <div className="panel-heading"><h2><Icon name="auto_awesome" /> Tùy chỉnh cho NutriPlan AI</h2><span className="pill">Chưa hỗ trợ</span></div>
          <dl><div><dt>Chế độ ăn ưu tiên</dt><dd>Chưa có tùy chọn được lưu</dd></div>
            <div><dt>Thành phần cần tránh</dt><dd>Chưa có danh sách</dd></div>
            <div><dt>Ghi chú cho trợ lý AI</dt><dd>Chưa có ghi chú</dd></div></dl>
        </section>
        <section className="panel profile-preferences">
          <div className="panel-heading"><h2><Icon name="water_drop" /> Nhắc nhở lành mạnh</h2><span className="pill">Chưa hỗ trợ</span></div>
          <dl><div><dt>Nhắc uống nước</dt><dd>Chưa có lịch nhắc</dd></div>
            <div><dt>Gợi ý thực đơn buổi sáng</dt><dd>Chưa có lịch nhắc</dd></div></dl>
        </section>
      </>}
    </form></div>;
}

const fmt = (n: number, digits = 0) => n.toLocaleString("vi-VN", { maximumFractionDigits: digits });
export function MetricsDetails({ view, openMeals }: { view: ProfileView | null; openMeals: () => void }) {
  const metrics = view?.metrics;
  const profile = view?.profile;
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
    </section>
    {metrics && <section className="source-panel"><span className="source-mark" aria-hidden="true">i</span>
      <div><h2>Nguồn và cách tính</h2><p>Năng lượng nghỉ ước tính theo công thức
        {" "}<a href="https://pubmed.ncbi.nlm.nih.gov/2305711/" target="_blank" rel="noreferrer">Mifflin–St Jeor (1990) ↗</a>.
        Hệ số vận động, kcal mục tiêu, macro và nước là tham số của đồ án.</p>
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
    <Field name="newPassword" label="Mật khẩu mới" errors={fields} hint="Ít nhất 12 ký tự, tối đa 72 byte UTF-8."><input id="newPassword" name="newPassword" type="password" required autoComplete="new-password" minLength={12} maxLength={72} /></Field>
    <Field name="confirm" label="Nhập lại mật khẩu mới"><input id="confirm" name="confirm" type="password" required autoComplete="new-password" minLength={12} maxLength={72} /></Field>
    <button className="primary" disabled={busy}>{busy ? "Đang đổi…" : "Đổi mật khẩu"}</button></form>;
}
