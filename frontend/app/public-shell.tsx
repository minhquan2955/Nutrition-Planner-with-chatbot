import Link from "next/link";
import type { ReactNode } from "react";
import { LandingBrand } from "./landing-chrome";
import { LandingMotion } from "./landing-motion";
import "./dashboard.css";

export function PublicShell({
  active,
  title,
  description,
  children,
}: {
  active: "foods" | "calculator";
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="workspace app-theme public-page">
      <LandingMotion workspace />
      <a className="skip-link" href="#public-content">Đến nội dung chính</a>
      <header className="public-topbar">
        <div className="public-topbar-inner">
          <LandingBrand href="/" className="app-brand" />
          <nav className="public-nav" aria-label="Công cụ công khai">
            <Link href="/" className="public-nav-link">
              Trang chủ
            </Link>
            <Link href="/foods" className={active === "foods" ? "public-nav-link active" : "public-nav-link"}
              aria-current={active === "foods" ? "page" : undefined}>
              Tra cứu thực phẩm
            </Link>
            <Link href="/calculator" className={active === "calculator" ? "public-nav-link active" : "public-nav-link"}
              aria-current={active === "calculator" ? "page" : undefined}>
              Tính BMI &amp; TDEE
            </Link>
          </nav>
          <Link href="/app" className="primary-btn">Vào ứng dụng</Link>
        </div>
      </header>
      <main id="public-content" className="public-main">
        <header className="public-hero">
          <h1>{title}</h1>
          <p className="muted">{description}</p>
        </header>
        {children}
        <footer className="content-footer">
          NutriPlan · Công cụ tra cứu tham khảo miễn phí —{" "}
          <Link href="/app">Đăng nhập để lưu hồ sơ, tạo thực đơn AI và ghi nhật ký ăn uống →</Link>
        </footer>
      </main>
    </div>
  );
}
