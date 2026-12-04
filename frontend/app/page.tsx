"use client";
import { useEffect, useState } from "react";
import { api, ApiError, type Account, type ProfileView } from "../lib/api";
import { AuthForm, Brand, Icon, MetricsDetails, Notice, PasswordForm, ProfileForm } from "./components";
import { ChatScreen } from "./chat";
import { Dashboard } from "./dashboard";
import { MealPlanScreen } from "./meal-plan";
import { Catalog } from "./catalog";
import { RagDocumentsScreen } from "./rag-documents";

const navigation = [
  ["dashboard", "home", "Tổng quan"], ["catalog", "search", "Tra cứu"], ["chat", "smart_toy", "Chatbot"],
  ["meals", "restaurant_menu", "Thực đơn"], ["metrics", "monitoring", "Chỉ số"], ["profile", "person", "Hồ sơ"],
  ["password", "lock", "Mật khẩu"], ["documents", "picture_as_pdf", "Tài liệu RAG"],
] as const;
type Screen = typeof navigation[number][0];

async function fetchProfile() {
  try { return await api<ProfileView>("/me/profile"); }
  catch (error) { if (error instanceof ApiError && error.status === 404) return null; throw error; }
}

export default function Page() {
  const [account, setAccount] = useState<Account | null>(null);
  const [profile, setProfile] = useState<ProfileView | null>(null);
  const [screen, setScreen] = useState<Screen>("dashboard");
  const [loading, setLoading] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const onStorage = (event: StorageEvent) => { if (event.key === "nutrition-auth-change") window.location.reload(); };
    const onSessionChanged = () => { setAccount(null); setProfile(null); setError(null); setNotice("Phiên đăng nhập đã thay đổi hoặc hết hạn. Vui lòng đăng nhập lại."); };
    window.addEventListener("storage", onStorage); window.addEventListener("nutrition-session-changed", onSessionChanged);
    return () => { window.removeEventListener("storage", onStorage); window.removeEventListener("nutrition-session-changed", onSessionChanged); };
  }, []);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const user = await api<Account>("/auth/me");
        if (!active) return;
        setAccount(user);
        const p = await fetchProfile();
        if (active) { setProfile(p); setScreen(p ? "dashboard" : "profile"); }
      } catch (e) { if (active && !(e instanceof ApiError && e.status === 401)) setError(e); }
      finally { if (active) setLoading(false); }
    }
    void load(); return () => { active = false; };
  }, []);
  async function loadProfile() {
    const p = await fetchProfile();
    setProfile(p); return p;
  }
  async function login(user: Account) {
    const p = await loadProfile();
    setAccount(user); setScreen(p ? "dashboard" : "profile"); setError(null); setNotice("");
  }
  function signedOut(message = "") { setMenuOpen(false); setAccount(null); setProfile(null); setError(null); setNotice(message); }
  async function logout() {
    try { await api("/auth/logout", "POST"); signedOut("Bạn đã đăng xuất."); }
    catch (e) { if (e instanceof ApiError && e.status === 401) signedOut("Phiên đã hết hạn. Vui lòng đăng nhập lại."); else setError(e); }
  }
  function navigate(next: Screen) {
    if (next === "chat") setChatDraft("");
    setScreen(next);
    setError(null);
    setNotice("");
    setMenuOpen(false);
    window.scrollTo({ top: 0 });
  }
  function openChat(draft: string) {
    navigate("chat");
    setChatDraft(draft);
  }
  if (loading) return <main className="loading" role="status"><Brand /><p>Đang tải hồ sơ của bạn…</p></main>;
  if (!account) return <AuthForm onLogin={login} notice={notice} loadError={error} />;

  return <div className="app-layout">
    <a className="skip-link" href="#content">Đến nội dung chính</a>
    <aside className="sidebar" onKeyDown={event => {
      if (event.key === "Escape" && menuOpen) {
        setMenuOpen(false);
        document.getElementById("menu-toggle")?.focus();
      }
    }}>
      <div className="sidebar-heading">
        <Brand />
        <button id="menu-toggle" type="button" className="secondary menu-toggle" aria-expanded={menuOpen}
          aria-controls="main-navigation" onClick={() => setMenuOpen(open => !open)}><Icon name="menu" /> Điều hướng</button>
      </div>
      <nav id="main-navigation" className={menuOpen ? "menu-open" : ""} aria-label="Điều hướng chính">
        {navigation.filter(([id]) => id !== "documents" || account.role === "ADMIN")
          .map(([id, icon, label]) => <button key={id} className={screen === id ? "nav-item active" : "nav-item"}
            aria-current={screen === id ? "page" : undefined} onClick={() => navigate(id)}>
            <Icon name={icon} />{label}
          </button>)}
        <button className="nav-item logout" onClick={logout}><Icon name="logout" />Đăng xuất</button>
      </nav>
    </aside>
    <div className={screen === "dashboard" ? "main-layout overview-layout" : "main-layout"}>
      <header className="topbar">
        {screen === "dashboard" ? <div className="overview-heading">
          <h1>Chào mừng trở lại với NutriPlan! <span aria-hidden="true">👋</span></h1>
          <p>Lên kế hoạch dinh dưỡng cá nhân hóa cùng AI, phù hợp với mục tiêu và lối sống của bạn.</p>
        </div> : <span className="breadcrumb">{navigation.find(([id]) => id === screen)?.[2]}</span>}
        <div className="account">
          <span className="avatar" aria-hidden="true">{account.displayName.slice(0, 1).toUpperCase()}</span>
          <div><small>{account.role === "ADMIN" ? "Quản trị viên" : "Xin chào,"}</small><strong>{account.displayName}</strong></div>
        </div>
      </header>

      <main id="content" className="content"><Notice error={error} />{notice && <div className="notice" role="status">{notice}</div>}
        {screen === "dashboard" && <Dashboard view={profile} edit={() => navigate("profile")}
          openMeals={() => navigate("meals")} openChat={openChat}
          openCatalog={() => navigate("catalog")} openMetrics={() => navigate("metrics")} />}
        {screen === "catalog" && <Catalog openChat={openChat} />}
        {screen === "metrics" && <>
          <header className="page-heading"><div><h1>BMI &amp; TDEE</h1><p className="muted">Cập nhật thông số cơ thể để tính mức năng lượng và dinh dưỡng theo mục tiêu.</p></div></header>
          <div className="metrics-layout">
            <ProfileForm key={profile?.version || 0} current={profile} account={account} calculator
              onSave={p => { setProfile(p); setNotice("Đã cập nhật chỉ số."); }}
              onDelete={() => undefined} onReload={async () => { await loadProfile(); }} />
            <MetricsDetails view={profile} openMeals={() => navigate("meals")} />
          </div>
        </>}
        {screen === "profile" && <ProfileForm key={profile?.version || 0} current={profile} account={account}
          onSave={p => { setProfile(p); setScreen("dashboard"); setNotice("Đã lưu hồ sơ."); window.scrollTo({ top: 0, behavior: "smooth" }); }}
          onDelete={() => { setProfile(null); setNotice("Đã xóa hồ sơ hiện tại."); }}
          onReload={async () => { await loadProfile(); }} />}
        {screen === "meals" && <MealPlanScreen targetKcal={profile?.metrics?.targetKcal}
          hasProfile={!!profile} editProfile={() => navigate("profile")} openChat={openChat} />}
        {screen === "chat" && <ChatScreen initialDraft={chatDraft} profile={profile} />}
        {screen === "documents" && account.role === "ADMIN" && <RagDocumentsScreen />}
        {screen === "password" && <PasswordForm onChanged={() => signedOut("Đã đổi mật khẩu và đăng xuất tất cả phiên. Vui lòng đăng nhập lại.")} />}
        <footer className="content-footer">NutriPlan · Thông tin tham khảo cho đồ án, không thay thế tư vấn chuyên môn.</footer>
      </main>
    </div></div>;
}
