"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useWorkspace } from "../../../lib/workspace-context";
import { AccountMenu } from "../../account-menu";
import { Icon, Notice } from "../../components";
import { LandingBrand } from "../../landing-chrome";

const adminNavigation = [
  ["/admin", "dashboard", "Tổng quan"],
  ["/admin/rag-documents", "picture_as_pdf", "Tài liệu RAG"],
] as const;

const adminHeadings: Record<string, [string, string]> = {
  "/admin": ["Quản trị hệ thống", "Trung tâm điều hành kho tri thức RAG và các phân hệ quản trị NutriPlan."],
  "/admin/rag-documents": ["Quản lý tài liệu RAG", "Nạp PDF, đối chiếu đoạn trích với bản gốc, rồi kích hoạt tài liệu cho Greenie."],
};

export default function AdminPortalLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { account, loading, initialized, error, notice, ensureLoaded, logout, setError, setNotice } = useWorkspace();
  const [menuOpenPath, setMenuOpenPath] = useState<string | null>(null);
  const menuOpen = menuOpenPath === pathname;

  useEffect(() => {
    void ensureLoaded();
  }, [ensureLoaded]);

  useEffect(() => {
    if (!initialized || loading) return;
    if (!account) {
      router.replace("/login");
      return;
    }
    if (account.role !== "ADMIN") {
      setNotice("Tài khoản của bạn không có quyền truy cập khu vực quản trị.");
      router.replace("/app/dashboard");
    }
  }, [account, initialized, loading, router, setNotice]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);

  async function handleLogout() {
    setMenuOpenPath(null);
    const ok = await logout();
    if (ok) router.replace("/login");
  }

  if (!initialized || loading || !account || account.role !== "ADMIN") {
    return (
      <div className="app-theme" style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: "24px" }}>
        <p className="muted" role="status">Đang xác thực quyền quản trị…</p>
      </div>
    );
  }

  const [title, description] = adminHeadings[pathname] ?? ["Quản trị NutriPlan", "Khu vực quản trị hệ thống."];

  return (
    <div className="app-theme app-layout">
      <a className="skip-link" href="#content">Đến nội dung chính</a>
      <aside
        className="sidebar"
        onKeyDown={event => {
          if (event.key === "Escape" && menuOpen) {
            setMenuOpenPath(null);
            document.getElementById("admin-menu-toggle")?.focus();
          }
        }}
      >
        <div className="sidebar-heading">
          <LandingBrand href="/admin" className="app-brand" />
          <button
            id="admin-menu-toggle"
            type="button"
            className="menu-toggle"
            aria-expanded={menuOpen}
            aria-label="Điều hướng quản trị"
            aria-controls="admin-navigation"
            onClick={() => setMenuOpenPath(current => (current === pathname ? null : pathname))}
          >
            <Icon name={menuOpen ? "close" : "menu"} />
          </button>
        </div>
        <p className="eyebrow muted" style={{ paddingInline: "14px", marginBottom: "10px" }}>
          Khu vực quản trị
        </p>
        <nav id="admin-navigation" className={menuOpen ? "menu-open" : ""} aria-label="Điều hướng quản trị">
          {adminNavigation.map(([href, icon, label]) => {
            const active = href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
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
          <Link
            href="/app/dashboard"
            className="nav-item"
            onClick={() => {
              setError(null);
              setNotice("");
              setMenuOpenPath(null);
            }}
          >
            <Icon name="open_in_new" />
            Trang người dùng
          </Link>
          <button type="button" className="nav-item logout" onClick={handleLogout}>
            <Icon name="logout" />
            Đăng xuất
          </button>
        </nav>
      </aside>
      <div className="main-layout">
        <main id="content" className="content">
          <header className="page-heading">
            <div>
              <h1>{title}</h1>
              <p className="muted">{description}</p>
            </div>
            <AccountMenu name={account.displayName} />
          </header>
          <Notice error={error} />
          {notice && <div className="notice" role="status">{notice}</div>}
          {children}
          <footer className="content-footer">
            NutriPlan Admin · Quản trị viên không truy cập hồ sơ hoặc hội thoại cá nhân của người dùng.
          </footer>
        </main>
      </div>
    </div>
  );
}
