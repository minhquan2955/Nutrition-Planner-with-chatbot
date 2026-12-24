"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useWorkspace } from "../../../lib/workspace-context";
import { AccountMenu, accountSections } from "../../account-menu";
import { ChecklistNotifications } from "../../checklist-reminder";
import { Icon, Notice } from "../../components";
import { LandingBrand } from "../../landing-chrome";
import "../../dashboard.css";

const userNavigation = [
  ["/app/dashboard", "home", "Tổng quan"],
  ["/app/catalog", "search", "Tra cứu"],
  ["/app/chat", "smart_toy", "Greenie"],
  ["/app/meals", "restaurant_menu", "Thực đơn"],
  ["/app/metrics", "monitoring", "Chỉ số"],
] as const;

const headings: Record<string, [string, string]> = {
  "/app/dashboard": ["Tổng quan", "Kế hoạch dinh dưỡng của bạn"],
  "/app/catalog": ["Tra cứu dinh dưỡng", "Tìm thực phẩm và xem thành phần dinh dưỡng."],
  "/app/chat": ["Greenie · Trợ lý dinh dưỡng", "Hỏi đáp thành phần món ăn, tính khẩu phần và xem tài liệu tham khảo."],
  "/app/meals": ["Thực đơn", "Xem và tạo gợi ý bữa ăn theo ngày."],
  "/app/metrics": ["BMI & TDEE", "Cập nhật thông số cơ thể để tính mức năng lượng và dinh dưỡng theo mục tiêu."],
  "/app/profile": ["Tài khoản", "Quản lý thông tin cá nhân và bảo mật tài khoản."],
  "/app/settings": ["Tài khoản", "Quản lý thông tin cá nhân và bảo mật tài khoản."],
};

export default function UserPortalLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { account, loading, initialized, error, notice, ensureLoaded, logout, setError, setNotice } = useWorkspace();
  const [menuOpenPath, setMenuOpenPath] = useState<string | null>(null);
  const menuOpen = menuOpenPath === pathname;

  useEffect(() => {
    void ensureLoaded();
  }, [ensureLoaded]);

  useEffect(() => {
    if (initialized && !loading && !account) {
      router.replace("/login");
    }
  }, [account, initialized, loading, router]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);

  async function handleLogout() {
    setMenuOpenPath(null);
    const ok = await logout();
    if (ok) router.replace("/login");
  }

  if (!initialized || loading || !account) {
    return (
      <div className="app-theme" style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: "24px" }}>
        <p className="muted" role="status">Đang kiểm tra phiên đăng nhập…</p>
      </div>
    );
  }

  const isDashboard = pathname === "/app/dashboard";
  const isAccountSection = pathname === "/app/profile" || pathname === "/app/settings";
  const [title, description] = headings[pathname] ?? ["NutriPlan", "Không gian dinh dưỡng cá nhân"];

  return (
    <div className={`app-theme app-layout${isDashboard ? " home-screen" : ""}`}>
      <ChecklistNotifications accountId={account.id} />
      <a className="skip-link" href="#content">Đến nội dung chính</a>
      <aside
        className="sidebar"
        onKeyDown={event => {
          if (event.key === "Escape" && menuOpen) {
            setMenuOpenPath(null);
            document.getElementById("menu-toggle")?.focus();
          }
        }}
      >
        <div className="sidebar-heading">
          <LandingBrand href="/" className="app-brand" />
          <button
            id="menu-toggle"
            type="button"
            className="menu-toggle"
            aria-expanded={menuOpen}
            aria-label="Điều hướng"
            aria-controls="main-navigation"
            onClick={() => setMenuOpenPath(current => (current === pathname ? null : pathname))}
          >
            <Icon name={menuOpen ? "close" : "menu"} />
          </button>
        </div>
        <nav id="main-navigation" className={menuOpen ? "menu-open" : ""} aria-label="Điều hướng chính">
          {userNavigation.map(([href, icon, label]) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className={active ? "nav-item active" : "nav-item"}
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  setError(null);
                  setNotice("");
                  setMenuOpenPath(null);
                }}
              >
                <Icon name={icon} />
                {label}
              </Link>
            );
          })}
          {account.role === "ADMIN" && (
            <Link
              href="/admin"
              className="nav-item"
              onClick={() => {
                setError(null);
                setNotice("");
                setMenuOpenPath(null);
              }}
            >
              <Icon name="admin_panel_settings" />
              Trang quản trị
            </Link>
          )}
          <button type="button" className="nav-item logout" onClick={handleLogout}>
            <Icon name="logout" />
            Đăng xuất
          </button>
        </nav>
      </aside>
      <div className="main-layout">
        <main id="content" className="content">
          {!isDashboard && (
            <header className="page-heading">
              <div>
                <h1>{title}</h1>
                <p className="muted">{description}</p>
              </div>
              <AccountMenu name={account.displayName} />
            </header>
          )}
          <Notice error={error} />
          {notice && <div className="notice" role="status">{notice}</div>}
          {isAccountSection && (
            <nav className="account-sections" aria-label="Các mục tài khoản">
              {accountSections.map(([href, icon, label]) => (
                <Link
                  key={href}
                  href={href}
                  className={pathname === href ? "nav-item active" : "nav-item"}
                  aria-current={pathname === href ? "page" : undefined}
                >
                  <Icon name={icon} />
                  {label}
                </Link>
              ))}
            </nav>
          )}
          {children}
          <footer className="content-footer">
            NutriPlan · Thông tin tham khảo cho đồ án, không thay thế tư vấn chuyên môn. ·{" "}
            <Link href="/privacy">Chính sách riêng tư</Link> · <Link href="/terms">Điều khoản</Link>
          </footer>
        </main>
      </div>
    </div>
  );
}
