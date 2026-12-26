"use client";
import { useEffect, useRef, useState } from "react";
import { api, ApiError, type Account, type ProfileView } from "../../lib/api";
import { AuthForm } from "../auth-form";
import { AccountDetailsForm, Icon, MetricsDetails, Notice, PasswordForm, ProfileForm, UserAvatar } from "../components";
import { LandingBrand } from "../landing-chrome";
import { AdminOpsScreen } from "../admin-ops";
import { LandingMotion } from "../landing-motion";
import { ChatScreen } from "../chat";
import { ChecklistNotifications } from "../checklist-reminder";
import { ChecklistReminderSettings } from "../checklist-settings";
import { Dashboard } from "../dashboard";
import { FoodDiaryScreen } from "../food-diary";
import { GroceryListScreen } from "../grocery-list";
import { MealPlanScreen, type Range } from "../meal-calendar";
import { ReportsScreen } from "../reports";
import { Catalog } from "../catalog";
import { RagDocumentsScreen } from "../rag-documents";
import "../dashboard.css";

const navigation = [
  ["dashboard", "home", "Tổng quan"], ["diary", "calendar_today", "Nhật ký ăn"], ["grocery", "rice_bowl", "Đi chợ"],
  ["reports", "monitoring", "Báo cáo"], ["catalog", "search", "Tra cứu"], ["chat", "smart_toy", "Greenie"],
  ["meals", "restaurant_menu", "Thực đơn"], ["metrics", "monitor_weight", "Chỉ số"],
  ["admin", "lock", "Quản trị"], ["documents", "picture_as_pdf", "Tài liệu RAG"],
] as const;
const accountSections = [["profile", "person", "Hồ sơ"], ["account", "lock", "Tài khoản"]] as const;
type AccountSection = typeof accountSections[number][0];
type Screen = typeof navigation[number][0] | AccountSection;
const validScreens = new Set<string>([...navigation.map(([id]) => id), ...accountSections.map(([id]) => id)]);

function screenFromUrl(role: Account["role"]): Screen | null {
  if (typeof window === "undefined") return null;
  const tab = new URLSearchParams(window.location.search).get("tab");
  if (!tab || !validScreens.has(tab)) return null;
  if ((tab === "admin" || tab === "documents") && role !== "ADMIN") return "dashboard";
  return tab as Screen;
}

function screenUrl(next: Screen): string {
  return next === "dashboard" ? "/app" : `/app?tab=${next}`;
}

const headings: Record<Screen, [string, string]> = {
  dashboard: ["Tổng quan", "Kế hoạch dinh dưỡng của bạn"],
  diary: ["Nhật ký ăn uống", "Ghi nhận thực phẩm thực tế theo ngày và theo dõi lượng năng lượng đã nạp."],
  grocery: ["Danh sách đi chợ", "Tự động gom khối lượng nguyên liệu từ thực đơn đã lưu theo ngày hoặc theo tuần."],
  reports: ["Báo cáo dinh dưỡng", "Theo dõi lượng năng lượng thực nạp, cân bằng Macro, mức độ tuân thủ mục tiêu và xu hướng cân nặng."],
  catalog: ["Tra cứu dinh dưỡng", "Tìm thực phẩm và xem thành phần dinh dưỡng."],
  chat: ["Greenie · Trợ lý dinh dưỡng", "Hỏi đáp thành phần món ăn, tính khẩu phần và xem tài liệu tham khảo."],
  meals: ["Thực đơn", "Xem và tạo gợi ý bữa ăn theo ngày."],
  metrics: ["BMI & TDEE", "Cập nhật thông số cơ thể để tính mức năng lượng và dinh dưỡng theo mục tiêu."],
  profile: ["Hồ sơ cá nhân", "Cập nhật thông số cơ thể, mức độ vận động và mục tiêu dinh dưỡng của bạn."],
  account: ["Tài khoản", "Quản lý thông tin cá nhân và bảo mật tài khoản."],
  admin: ["Quản trị hệ thống", "Thống kê vận hành, quản lý tài khoản và danh mục thực phẩm tra cứu."],
  documents: ["Quản lý tài liệu RAG", "Nạp PDF, đối chiếu đoạn trích với bản gốc, rồi kích hoạt tài liệu cho Greenie."],
};

function AccountMenu({ name, avatarUrl, screen, onSelect }: { name: string; avatarUrl?: string | null; screen: Screen; onSelect: (section: AccountSection) => void }) {
  const [mode, setMode] = useState<"closed" | "hover" | "open">("closed");
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const expanded = mode !== "closed";

  useEffect(() => {
    if (!expanded) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setMode("closed");
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [expanded]);

  return <div ref={container} className="account-menu"
    onPointerEnter={event => {
      if (event.pointerType === "mouse") setMode(previous => previous === "open" ? "open" : "hover");
    }}
    onPointerLeave={event => {
      if (event.pointerType === "mouse" && !event.currentTarget.contains(document.activeElement)) {
        setMode(previous => previous === "hover" ? "closed" : previous);
      }
    }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setMode("closed"); }}
    onKeyDown={event => {
      if (event.key === "Escape" && expanded) {
        setMode("closed");
        trigger.current?.focus();
      }
    }}>
    <button ref={trigger} type="button" className="account" aria-label={`Tài khoản của ${name}`}
      aria-expanded={expanded} aria-controls="account-navigation"
      onClick={() => setMode(previous => previous === "open" ? "closed" : "open")}>
      <UserAvatar name={name} avatarUrl={avatarUrl} />
      <strong>{name}</strong><Icon name="chevron_right" />
    </button>
    <nav id="account-navigation" className="account-dropdown" aria-label="Menu tài khoản" hidden={!expanded}>
      {accountSections.map(([id, icon, label]) => <button key={id} type="button" className="nav-item"
        aria-current={screen === id ? "page" : undefined} onClick={() => {
          setMode("closed");
          onSelect(id);
          trigger.current?.focus();
        }}><Icon name={icon} />{label}</button>)}
    </nav>
  </div>;
}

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
  const [mealRange, setMealRange] = useState<Range>();
  const [chatDraft, setChatDraft] = useState("");
  const [search, setSearch] = useState("");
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
        if (active) {
          const initial = screenFromUrl(user.role) ?? (p || window.location.hash === "#checklist" ? "dashboard" : "profile");
          setProfile(p);
          setScreen(initial);
          const targetUrl = window.location.hash === "#checklist" && initial === "dashboard" ? "/app#checklist" : screenUrl(initial);
          window.history.replaceState({ nutriScreen: initial }, "", targetUrl);
        }
      } catch (e) { if (active && !(e instanceof ApiError && e.status === 401)) setError(e); }
      finally { if (active) setLoading(false); }
    }
    void load(); return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!account) return;
    const onPopState = () => {
      const fromUrl = screenFromUrl(account.role) ?? "dashboard";
      setScreen(fromUrl);
      setError(null);
      setNotice("");
      setMenuOpen(false);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [account]);
  async function loadProfile() {
    const p = await fetchProfile();
    setProfile(p); return p;
  }
  function saveProfile(p: ProfileView) {
    setProfile(p);
    setAccount(previous => previous ? { ...previous, birthDate: p.profile.birthDate } : null);
  }
  async function login(user: Account) {
    const p = await loadProfile();
    const initial = p ? "dashboard" : "profile";
    setAccount(user);
    setScreen(initial);
    window.history.replaceState({ nutriScreen: initial }, "", screenUrl(initial));
    setError(null);
    setNotice("");
  }
  function signedOut(message = "") {
    window.history.replaceState(null, "", "/app");
    setMenuOpen(false); setAccount(null); setProfile(null); setError(null); setNotice(message);
  }
  async function logout() {
    try { await api("/auth/logout", "POST"); signedOut("Bạn đã đăng xuất."); }
    catch (e) { if (e instanceof ApiError && e.status === 401) signedOut("Phiên đã hết hạn. Vui lòng đăng nhập lại."); else setError(e); }
  }
  function navigate(next: Screen, range?: Range) {
    setSearch("");
    if (next === "chat") setChatDraft("");
    if (next === "meals") setMealRange(range);
    if (next !== screen) {
      window.history.pushState({ nutriScreen: next }, "", screenUrl(next));
    }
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
  if (loading || !account) return <div className="workspace auth-screen">
    <LandingMotion workspace />
    <AuthForm onLogin={login} notice={notice} loadError={error} loading={loading} />
  </div>;

  const [title, description] = headings[screen];
  return <div className={`workspace app-theme app-layout${screen === "dashboard" ? " home-screen" : ""}`}>
    <LandingMotion workspace />
    <ChecklistNotifications accountId={account.id} />
    <a className="skip-link" href="#content">Đến nội dung chính</a>
    <aside className="sidebar" onKeyDown={event => {
      if (event.key === "Escape" && menuOpen) {
        setMenuOpen(false);
        document.getElementById("menu-toggle")?.focus();
      }
    }}>
      <div className="sidebar-heading">
        <LandingBrand href="/" className="app-brand" />
        <button id="menu-toggle" type="button" className="menu-toggle" aria-expanded={menuOpen} aria-label="Điều hướng"
          aria-controls="main-navigation" onClick={() => setMenuOpen(open => !open)}><Icon name={menuOpen ? "close" : "menu"} /></button>
      </div>
      <nav id="main-navigation" className={menuOpen ? "menu-open" : ""} aria-label="Điều hướng chính">
        {navigation.filter(([id]) => (id !== "documents" && id !== "admin") || account.role === "ADMIN")
          .map(([id, icon, label]) => <button key={id} className={screen === id ? "nav-item active" : "nav-item"}
            aria-current={screen === id ? "page" : undefined} onClick={() => navigate(id)}>
            <Icon name={icon} />{label}
          </button>)}
        <button className="nav-item logout" onClick={logout}><Icon name="logout" />Đăng xuất</button>
      </nav>
    </aside>
    <div className="main-layout">
      <main id="content" className="content">
        {screen !== "dashboard" && <header className="page-heading">
          <div><h1>{title}</h1><p className="muted">{description}</p></div>
          <AccountMenu name={account.displayName} avatarUrl={account.avatarUrl} screen={screen} onSelect={navigate} />
        </header>}
        <Notice error={error} />{notice && <div className="notice" role="status">{notice}</div>}
        {(screen === "profile" || screen === "account") && <nav className="account-sections" aria-label="Các mục tài khoản">
          {accountSections.map(([id, icon, label]) => <button key={id} type="button" className="nav-item"
            aria-current={screen === id ? "page" : undefined} onClick={() => navigate(id)}><Icon name={icon} />{label}</button>)}
        </nav>}
        {screen === "dashboard" && <Dashboard accountId={account.id} view={profile} edit={() => navigate("profile")} onSave={saveProfile}
          header={<div><h1>{title}</h1><p>{description}</p></div>}
          account={<AccountMenu name={account.displayName} avatarUrl={account.avatarUrl} screen={screen} onSelect={navigate} />}
          openMeals={(date, dayCount = 1) => navigate("meals", date ? { startDate: date, dayCount } : undefined)}
          openDiary={() => navigate("diary")} openChat={openChat}
          openCatalog={query => { navigate("catalog"); setSearch(query); }} openMetrics={() => navigate("metrics")} />}
        {screen === "diary" && <FoodDiaryScreen profile={profile} />}
        {screen === "grocery" && <GroceryListScreen accountId={account.id}
          openMeals={(date, dayCount = 7) => navigate("meals", date ? { startDate: date, dayCount } : undefined)} />}
        {screen === "reports" && <ReportsScreen profile={profile} openDiary={() => navigate("diary")} openProfile={() => navigate("profile")} />}
        {screen === "catalog" && <Catalog initialQuery={search} />}
        {screen === "metrics" &&
          <div className="metrics-layout">
            <ProfileForm key={profile?.version || 0} current={profile} account={account} calculator
              onSave={p => { saveProfile(p); setNotice("Đã cập nhật chỉ số."); }}
              onDelete={() => undefined} onReload={async () => { await loadProfile(); }} />
            <MetricsDetails view={profile} openMeals={() => navigate("meals")} />
          </div>
        }
        {screen === "profile" && <ProfileForm key={profile?.version || 0} current={profile} account={account}
          onAccountChange={updated => { setAccount(updated); setNotice(updated.avatarUrl ? "Đã cập nhật ảnh đại diện." : "Đã xóa ảnh đại diện."); }}
          onSave={p => { saveProfile(p); if (!profile) navigate("dashboard"); setNotice("Đã lưu hồ sơ."); }}
          onDelete={() => { setProfile(null); setNotice("Đã xóa hồ sơ hiện tại."); }}
          onReload={async () => { await loadProfile(); }} />}
        {screen === "meals" && <MealPlanScreen initialRange={mealRange} targetKcal={profile?.metrics?.targetKcal}
          hasProfile={!!profile} editProfile={() => navigate("profile")} openChat={openChat} />}
        {screen === "chat" && <ChatScreen initialDraft={chatDraft} openProfile={() => navigate("profile")}
          openMeals={(date, dayCount = 1) => navigate("meals", date ? { startDate: date, dayCount } : undefined)} />}
        {screen === "admin" && account.role === "ADMIN" && <AdminOpsScreen currentUserId={account.id} openDocuments={() => navigate("documents")} />}
        {screen === "documents" && account.role === "ADMIN" && <RagDocumentsScreen />}
        {screen === "account" && <div className="account-settings">
          <AccountDetailsForm key={JSON.stringify([account.displayName, account.birthDate, profile?.version])} account={account} profile={profile}
            onSaved={details => { setAccount(details.account); setProfile(details.profile); setNotice("Đã lưu thông tin tài khoản."); }}
            onReload={async () => { const [user, p] = await Promise.all([api<Account>("/auth/me"), fetchProfile()]); setAccount(user); setProfile(p); }} />
          <PasswordForm onChanged={() => signedOut("Đã đổi mật khẩu và đăng xuất tất cả phiên. Vui lòng đăng nhập lại.")} />
          <ChecklistReminderSettings />
        </div>}
        <footer className="content-footer">NutriPlan · Thông tin dinh dưỡng mang tính tham khảo, không thay thế tư vấn y tế chuyên môn.</footer>
      </main>
    </div></div>;
}
