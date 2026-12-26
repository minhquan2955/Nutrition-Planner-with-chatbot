"use client";

import { useEffect, useState } from "react";
import { api, type AdminFood, type AdminOverview, type AdminUser } from "../lib/api";
import { Icon, Notice } from "./components";

const num = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
const dateFmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" });

type AdminTab = "overview" | "users" | "foods";

type FoodFormState = {
  id: string | null;
  name: string;
  preparationState: string;
  kcalPer100g: string;
  proteinPer100g: string;
  fatPer100g: string;
  carbohydratePer100g: string;
  sourceTitle: string;
  sourceLocator: string;
  imageUrl: string;
};

const emptyForm: FoodFormState = {
  id: null,
  name: "",
  preparationState: "Đã chế biến",
  kcalPer100g: "",
  proteinPer100g: "",
  fatPer100g: "",
  carbohydratePer100g: "",
  sourceTitle: "Danh mục quản trị NutriPlan",
  sourceLocator: "Nhập bởi quản trị viên",
  imageUrl: "",
};

function FoodMiniThumb({ url, alt }: { url: string | null; alt: string }) {
  const [broken, setBroken] = useState(false);
  if (!url || broken) {
    return <span className="diary-thumb-fallback" aria-hidden="true"><Icon name="eco" /></span>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={alt} className="diary-thumb-img" loading="lazy" onError={() => setBroken(true)} />
  );
}

export function AdminOpsScreen({
  currentUserId,
  openDocuments,
}: {
  currentUserId: string;
  openDocuments: () => void;
}) {
  const [tab, setTab] = useState<AdminTab>("overview");
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [userQuery, setUserQuery] = useState("");
  const [userStatusFilter, setUserStatusFilter] = useState("");
  const [foods, setFoods] = useState<AdminFood[] | null>(null);
  const [foodQuery, setFoodQuery] = useState("");
  const [form, setForm] = useState<FoodFormState>(emptyForm);
  const [formOpen, setFormOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    api<AdminOverview>("/admin/overview")
      .then(data => { if (active) setOverview(data); })
      .catch(err => { if (active) setError(err); });
    return () => { active = false; };
  }, [reloadKey]);

  useEffect(() => {
    if (tab !== "users") return;
    let active = true;
    const params = new URLSearchParams();
    if (userQuery.trim()) params.set("q", userQuery.trim());
    if (userStatusFilter) params.set("status", userStatusFilter);
    const qs = params.toString();
    api<AdminUser[]>(`/admin/users${qs ? `?${qs}` : ""}`)
      .then(data => { if (active) { setUsers(data); setError(null); } })
      .catch(err => { if (active) setError(err); });
    return () => { active = false; };
  }, [tab, userQuery, userStatusFilter, reloadKey]);

  useEffect(() => {
    if (tab !== "foods") return;
    let active = true;
    const qs = foodQuery.trim() ? `?q=${encodeURIComponent(foodQuery.trim())}` : "";
    api<AdminFood[]>(`/admin/foods${qs}`)
      .then(data => { if (active) { setFoods(data); setError(null); } })
      .catch(err => { if (active) setError(err); });
    return () => { active = false; };
  }, [tab, foodQuery, reloadKey]);

  async function toggleUserStatus(user: AdminUser) {
    const nextStatus = user.status === "ACTIVE" ? "LOCKED" : "ACTIVE";
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      await api<AdminUser>(`/admin/users/${user.id}/status`, "PATCH", { status: nextStatus });
      setNotice(nextStatus === "LOCKED"
        ? `Đã khóa tài khoản ${user.email} và thu hồi phiên đăng nhập.`
        : `Đã mở khóa tài khoản ${user.email}.`);
      setReloadKey(k => k + 1);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  function startCreateFood() {
    setForm(emptyForm);
    setFormOpen(true);
    setError(null);
    setNotice("");
  }

  function startEditFood(food: AdminFood) {
    setForm({
      id: food.id,
      name: food.name,
      preparationState: food.preparationState ?? "Đã chế biến",
      kcalPer100g: String(food.kcalPer100g),
      proteinPer100g: String(food.proteinPer100g),
      fatPer100g: String(food.fatPer100g),
      carbohydratePer100g: String(food.carbohydratePer100g),
      sourceTitle: food.sourceTitle,
      sourceLocator: food.sourceLocator,
      imageUrl: food.imageUrl ?? "",
    });
    setFormOpen(true);
    setError(null);
    setNotice("");
  }

  async function submitFood(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice("");
    const payload = {
      name: form.name.trim(),
      preparationState: form.preparationState.trim(),
      kcalPer100g: Number(form.kcalPer100g),
      proteinPer100g: Number(form.proteinPer100g),
      fatPer100g: Number(form.fatPer100g),
      carbohydratePer100g: Number(form.carbohydratePer100g),
      sourceTitle: form.sourceTitle.trim(),
      sourceLocator: form.sourceLocator.trim(),
      imageUrl: form.imageUrl.trim() || null,
    };
    try {
      if (form.id) {
        await api<AdminFood>(`/admin/foods/${form.id}`, "PUT", payload);
        setNotice(`Đã cập nhật thực phẩm "${payload.name}".`);
      } else {
        await api<AdminFood>("/admin/foods", "POST", payload);
        setNotice(`Đã thêm thực phẩm mới "${payload.name}".`);
      }
      setFormOpen(false);
      setForm(emptyForm);
      setReloadKey(k => k + 1);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function deleteFood(id: string, name: string) {
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      await api(`/admin/foods/${id}`, "DELETE");
      setConfirmDeleteId(null);
      setNotice(`Đã xóa thực phẩm "${name}" khỏi danh mục tra cứu.`);
      setReloadKey(k => k + 1);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-screen">
      <nav className="admin-tabs panel" aria-label="Phân mục quản trị">
        <button type="button" className={tab === "overview" ? "primary-btn" : "secondary-btn"}
          onClick={() => { setTab("overview"); setError(null); setNotice(""); }}>
          <Icon name="monitoring" />Tổng quan hệ thống
        </button>
        <button type="button" className={tab === "users" ? "primary-btn" : "secondary-btn"}
          onClick={() => { setTab("users"); setError(null); setNotice(""); }}>
          <Icon name="users" />Tài khoản ({overview ? overview.totalUsers : "…"})
        </button>
        <button type="button" className={tab === "foods" ? "primary-btn" : "secondary-btn"}
          onClick={() => { setTab("foods"); setError(null); setNotice(""); }}>
          <Icon name="restaurant_menu" />Thực phẩm ({overview ? overview.totalFoods : "…"})
        </button>
        <button type="button" className="text-button" onClick={openDocuments}>
          <Icon name="picture_as_pdf" />Quản lý tài liệu RAG →
        </button>
      </nav>

      <Notice error={error} />
      {notice && <div className="notice" role="status">{notice}</div>}

      {tab === "overview" && (
        <section className="admin-overview-grid" aria-label="Thống kê hệ thống">
          {!overview ? (
            <p role="status" className="muted">Đang tải thống kê hệ thống…</p>
          ) : (
            <>
              <div className="panel intake-kpi">
                <span>Tài khoản hoạt động</span>
                <strong>{overview.activeUsers} <small>/ {overview.totalUsers}</small></strong>
                <small>{overview.adminUsers} quản trị viên · {overview.lockedUsers} đang bị khóa</small>
              </div>
              <div className="panel intake-kpi">
                <span>Danh mục thực phẩm tra cứu</span>
                <strong>{overview.totalFoods} <small>món</small></strong>
                <small>Hiển thị tại Tra cứu, Nhật ký ăn &amp; trang /foods</small>
              </div>
              <div className="panel intake-kpi">
                <span>Tài liệu PDF RAG</span>
                <strong>{overview.activeRagDocuments} <small>/ {overview.totalRagDocuments} hoạt động</small></strong>
                <small>Nguồn kiến thức chính thức cho Greenie</small>
              </div>
              <div className="panel intake-kpi">
                <span>Tác vụ tạo thực đơn AI</span>
                <strong>{overview.succeededMealPlanJobs} <small>/ {overview.totalMealPlanJobs} thành công</small></strong>
                <small>{overview.failedMealPlanJobs} thất bại hoặc hết thời gian chờ</small>
              </div>
              <div className="panel intake-kpi">
                <span>Bản ghi Nhật ký ăn uống</span>
                <strong>{overview.totalDiaryEntries} <small>bản ghi</small></strong>
                <small>Chỉ thống kê tổng số, bảo mật dữ liệu cá nhân</small>
              </div>
              <div className="panel intake-kpi">
                <span>Phạm vi quyền riêng tư</span>
                <strong>Đã tách biệt</strong>
                <small>Quản trị viên không xem hồ sơ sức khỏe hay hội thoại của người dùng</small>
              </div>
            </>
          )}
        </section>
      )}

      {tab === "users" && (
        <section className="panel admin-section">
          <div className="grocery-filter-bar">
            <div className="grocery-search">
              <Icon name="search" />
              <input value={userQuery} onChange={e => setUserQuery(e.target.value)}
                placeholder="Tìm theo email hoặc tên hiển thị..." aria-label="Tìm tài khoản" />
            </div>
            <select aria-label="Lọc theo trạng thái" value={userStatusFilter}
              onChange={e => setUserStatusFilter(e.target.value)}>
              <option value="">Tất cả trạng thái</option>
              <option value="ACTIVE">Đang hoạt động</option>
              <option value="LOCKED">Đã khóa</option>
            </select>
          </div>

          {!users ? (
            <p role="status" className="muted">Đang tải danh sách tài khoản…</p>
          ) : users.length === 0 ? (
            <p className="muted">Không tìm thấy tài khoản nào phù hợp.</p>
          ) : (
            <ul className="admin-list">
              {users.map(user => {
                const isSelf = user.id === currentUserId;
                return (
                  <li key={user.id} className="admin-row">
                    <div className="admin-row-main">
                      <div className="admin-row-title">
                        <strong>{user.displayName}</strong>
                        <span className={`admin-badge role-${user.role.toLowerCase()}`}>
                          {user.role === "ADMIN" ? "Quản trị" : "Người dùng"}
                        </span>
                        <span className={`admin-badge status-${user.status.toLowerCase()}`}>
                          {user.status === "ACTIVE" ? "Hoạt động" : "Đã khóa"}
                        </span>
                        {isSelf && <span className="admin-badge">Bạn</span>}
                      </div>
                      <small>{user.email} · Tạo lúc {dateFmt.format(new Date(user.createdAt))}</small>
                    </div>
                    <div className="diary-row-actions">
                      {isSelf ? (
                        <small className="muted">Không thể tự khóa</small>
                      ) : (
                        <button type="button"
                          className={user.status === "ACTIVE" ? "secondary-btn" : "primary-btn"}
                          disabled={busy}
                          onClick={() => toggleUserStatus(user)}>
                          <Icon name={user.status === "ACTIVE" ? "lock" : "lock_open"} />{user.status === "ACTIVE" ? "Khóa tài khoản" : "Mở khóa"}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {tab === "foods" && (
        <section className="panel admin-section">
          <div className="grocery-filter-bar">
            <div className="grocery-search">
              <Icon name="search" />
              <input value={foodQuery} onChange={e => setFoodQuery(e.target.value)}
                placeholder="Tìm thực phẩm theo tên (có dấu / không dấu)..." aria-label="Tìm thực phẩm quản trị" />
            </div>
            <button type="button" className="primary-btn" onClick={startCreateFood}>
              <Icon name="add" />Thêm thực phẩm mới
            </button>
          </div>

          {formOpen && (
            <form onSubmit={submitFood} className="admin-food-form">
              <h3>{form.id ? `Chỉnh sửa thực phẩm (${form.id})` : "Thêm thực phẩm mới (theo 100 g)"}</h3>
              <div className="diary-form-row">
                <label className="field">
                  <span>Tên thực phẩm</span>
                  <input required maxLength={200} value={form.name}
                    onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Ví dụ: Ức gà luộc" />
                </label>
                <label className="field">
                  <span>Trạng thái chế biến</span>
                  <input maxLength={100} value={form.preparationState}
                    onChange={e => setForm({ ...form, preparationState: e.target.value })} placeholder="Luộc / Hấp / Đã chế biến" />
                </label>
              </div>
              <div className="admin-macro-inputs">
                <label className="field">
                  <span>Kcal / 100g</span>
                  <input type="number" required min="0" max="2000" step="0.01" value={form.kcalPer100g}
                    onChange={e => setForm({ ...form, kcalPer100g: e.target.value })} />
                </label>
                <label className="field">
                  <span>Protein (g)</span>
                  <input type="number" required min="0" max="100" step="0.01" value={form.proteinPer100g}
                    onChange={e => setForm({ ...form, proteinPer100g: e.target.value })} />
                </label>
                <label className="field">
                  <span>Carb (g)</span>
                  <input type="number" required min="0" max="100" step="0.01" value={form.carbohydratePer100g}
                    onChange={e => setForm({ ...form, carbohydratePer100g: e.target.value })} />
                </label>
                <label className="field">
                  <span>Fat (g)</span>
                  <input type="number" required min="0" max="100" step="0.01" value={form.fatPer100g}
                    onChange={e => setForm({ ...form, fatPer100g: e.target.value })} />
                </label>
              </div>
              <div className="diary-form-row">
                <label className="field">
                  <span>Nguồn dữ liệu</span>
                  <input value={form.sourceTitle} onChange={e => setForm({ ...form, sourceTitle: e.target.value })} />
                </label>
                <label className="field">
                  <span>Vị trí tham chiếu</span>
                  <input value={form.sourceLocator} onChange={e => setForm({ ...form, sourceLocator: e.target.value })} />
                </label>
              </div>
              <label className="field">
                <span>Đường dẫn ảnh (tùy chọn, bắt đầu bằng /foods/ hoặc https://)</span>
                <input value={form.imageUrl} onChange={e => setForm({ ...form, imageUrl: e.target.value })}
                  placeholder="/foods/items/food-001.png" />
              </label>
              <div className="diary-row-actions">
                <button type="submit" className="primary-btn" disabled={busy}>
                  {busy ? "Đang lưu..." : form.id ? "Lưu thay đổi" : "Tạo thực phẩm"}
                </button>
                <button type="button" className="text-button" onClick={() => setFormOpen(false)}>Hủy</button>
              </div>
            </form>
          )}

          {!foods ? (
            <p role="status" className="muted">Đang tải danh mục thực phẩm…</p>
          ) : foods.length === 0 ? (
            <p className="muted">Không tìm thấy thực phẩm khớp từ khóa.</p>
          ) : (
            <ul className="admin-list">
              {foods.slice(0, 60).map(food => (
                <li key={food.id} className="admin-row">
                  <FoodMiniThumb url={food.imageUrl} alt={food.name} />
                  <div className="admin-row-main">
                    <strong>{food.name}</strong>
                    <small>
                      {food.preparationState ?? "Đã chế biến"} · {num.format(food.kcalPer100g)} kcal
                      {" · "}P {num.format(food.proteinPer100g)}g · C {num.format(food.carbohydratePer100g)}g · F {num.format(food.fatPer100g)}g
                    </small>
                    <small>Nguồn: {food.sourceTitle} ({food.sourceLocator})</small>
                  </div>
                  <div className="diary-row-actions">
                    <button type="button" className="text-button" onClick={() => startEditFood(food)}>Sửa</button>
                    {confirmDeleteId === food.id ? (
                      <>
                        <button type="button" className="text-button checklist-delete" disabled={busy}
                          onClick={() => deleteFood(food.id, food.name)}>Xác nhận xóa</button>
                        <button type="button" className="text-button" onClick={() => setConfirmDeleteId(null)}>Hủy</button>
                      </>
                    ) : (
                      <button type="button" className="text-button checklist-delete" disabled={busy}
                        onClick={() => setConfirmDeleteId(food.id)}>Xóa</button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {foods && foods.length > 60 && (
            <p className="muted">Đang hiển thị 60 / {foods.length} thực phẩm. Nhập từ khóa để lọc nhanh hơn.</p>
          )}
        </section>
      )}
    </div>
  );
}
