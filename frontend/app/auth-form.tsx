"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, ApiError, type Account } from "../lib/api";
import { Field, Icon, Notice } from "./components";
import { LandingBrand } from "./landing-chrome";
import landing from "./landing.module.css";
import styles from "./auth.module.css";

function PasswordInput({ name, registering, invalid }: {
  name: string;
  registering: boolean;
  invalid: { "aria-invalid": boolean; "aria-describedby": string | undefined };
}) {
  const [visible, setVisible] = useState(false);
  return <div className={styles.fieldControl}>
    <span className={styles.fieldIcon}><Icon name="lock" /></span>
    <input {...invalid} id={name} name={name} type={visible ? "text" : "password"}
      placeholder={name === "confirmPassword" ? "Nhập lại mật khẩu" : registering ? "Nhập mật khẩu" : "Mật khẩu"}
      autoComplete={registering ? "new-password" : "current-password"} required
      minLength={name === "password" && registering ? 12 : undefined} maxLength={72} />
    <button type="button" className={styles.passwordToggle}
      aria-label={name === "confirmPassword" ? "Hiện xác nhận mật khẩu" : "Hiện mật khẩu"}
      aria-pressed={visible} onClick={() => setVisible(value => !value)}><Icon name={visible ? "visibility_off" : "visibility"} /></button>
  </div>;
}

export function AuthForm({ onLogin, notice, loadError, loading, initialMode = "login", routeLinks = false }: {
  onLogin: (account: Account) => Promise<void>;
  notice: string;
  loadError: unknown;
  loading: boolean;
  initialMode?: "login" | "register";
  routeLinks?: boolean;
}) {
  const [registering, setRegistering] = useState(initialMode === "register");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [confirmationError, setConfirmationError] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const focusTitleOnSwitch = useRef(false);
  useEffect(() => {
    if (!focusTitleOnSwitch.current) return;
    focusTitleOnSwitch.current = false;
    title.current?.focus();
  }, [registering]);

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

  return <div className={landing.theme}>
    <div className={landing.frame}>
      <div className={landing.scrim} aria-hidden="true" />
      <header className={styles.header}>
        <LandingBrand href="/" />
        <Link href="/" className={`${landing.cut} ${landing.glass} ${styles.back}`}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 12H5m6-6-6 6 6 6" />
          </svg>
          Trang chủ
        </Link>
      </header>
      <main className={styles.content}>
        <div className={styles.intro}>
          <p className={landing.eyebrow}>Ứng dụng dinh dưỡng cá nhân</p>
          <p className={`${landing.title} ${styles.tagline}`}>Dinh dưỡng <span>theo cách của bạn.</span></p>
          <p className={styles.introCopy}>Xem chỉ số dinh dưỡng, lên thực đơn theo mục tiêu và hỏi Greenie để nhận câu trả lời có dẫn nguồn PDF.</p>
        </div>
        <section className={`app-theme ${styles.card}`} aria-labelledby={loading ? undefined : "auth-title"} aria-busy={busy}>
          {loading ? <p className={styles.loading} role="status">Đang kiểm tra phiên đăng nhập…</p> : <>
            <div className={styles.formHeading}>
              <h1 id="auth-title" ref={title} tabIndex={-1}>
                <span className={styles.modeTitle} key={String(registering)}>{registering ? "Đăng ký tài khoản" : "Đăng nhập"}</span>
              </h1>
              <p>{registering ? "Tạo tài khoản NutriPlan bằng email của bạn." : "Sử dụng email và mật khẩu để vào NutriPlan."}</p>
            </div>
            {notice && <div className="notice" role="status">{notice}</div>}
            <Notice error={error ?? loadError} />
            <form className={styles.form} onSubmit={submit}>
              {registering && <Field name="displayName" label="Họ và tên" errors={fields}>
                <div className={styles.fieldControl}><span className={styles.fieldIcon}><Icon name="person" /></span>
                  <input {...invalid("displayName")} id="displayName" name="displayName" placeholder="Nhập họ và tên" autoComplete="name" required maxLength={100} />
                </div>
              </Field>}
              <Field name="email" label="Email" errors={fields}>
                <div className={styles.fieldControl}><span className={styles.fieldIcon}><Icon name="mail" /></span>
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
              <button type="submit" className={`primary ${styles.submit}`} disabled={busy}>
                {busy ? "Đang xử lý…" : registering ? "Đăng ký" : "Đăng nhập"}
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 12h15m-6-6 6 6-6 6" />
                </svg>
              </button>
            </form>
            <p className={styles.switch}>
              {registering ? "Đã có tài khoản?" : "Chưa có tài khoản?"}{" "}
              {routeLinks ? (
                <Link className={styles.switchButton} href={registering ? "/login" : "/register"}>
                  {registering ? "Đăng nhập" : "Đăng ký"}
                </Link>
              ) : (
                <button className={styles.switchButton} type="button" disabled={busy} onClick={() => {
                  focusTitleOnSwitch.current = true;
                  setRegistering(value => !value);
                  setError(null);
                  setConfirmationError("");
                }}>{registering ? "Đăng nhập" : "Đăng ký"}</button>
              )}
            </p>
            <p className={styles.legalLinks}>
              <Link href="/privacy">Chính sách riêng tư</Link>
              {" · "}
              <Link href="/terms">Điều khoản sử dụng</Link>
            </p>
          </>}
        </section>
      </main>
    </div>
  </div>;
}
