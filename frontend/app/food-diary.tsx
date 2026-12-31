"use client";

import { useEffect, useMemo, useState } from "react";
import {
  api,
  type DayDiary,
  type DiaryEntry,
  type DiaryMealSlot,
  type FoodLookupItem,
  type ProfileView,
} from "../lib/api";
import { Icon, Notice } from "./components";
import { shiftDate, vietnamDate } from "./meal-calendar";
import { recipeImageUrl } from "../lib/recipe-images";
import { searchKey } from "../lib/vietnamese-search";

const num = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
const fullDate = (date: string) => date.split("-").reverse().join("/");

const slotMeta: Record<DiaryMealSlot, { label: string; icon: string }> = {
  BREAKFAST: { label: "Bữa sáng", icon: "light_mode" },
  LUNCH: { label: "Bữa trưa", icon: "restaurant_menu" },
  DINNER: { label: "Bữa tối", icon: "dark_mode" },
  SNACK: { label: "Bữa phụ", icon: "eco" },
};
const slotOrder: DiaryMealSlot[] = ["BREAKFAST", "LUNCH", "DINNER", "SNACK"];

function FoodThumb({ url, alt }: { url?: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return (
      <span className="diary-thumb-fallback" aria-hidden="true">
        <Icon name="eco" />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={alt} className="diary-thumb-img" loading="lazy" onError={() => setFailed(true)} />
  );
}

export function FoodDiaryScreen({ profile, initialDate }: { profile: ProfileView | null; initialDate?: string }) {
  const [date, setDate] = useState(() => initialDate ?? vietnamDate.format(new Date()));
  const [diary, setDiary] = useState<DayDiary | null>(null);
  const [foods, setFoods] = useState<FoodLookupItem[]>([]);
  const [query, setQuery] = useState("");
  const [selectedFoodId, setSelectedFoodId] = useState("");
  const [mealSlot, setMealSlot] = useState<DiaryMealSlot>("BREAKFAST");
  const [grams, setGrams] = useState("100");
  const [note, setNote] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQty, setEditQty] = useState("");
  const [editSlot, setEditSlot] = useState<DiaryMealSlot>("BREAKFAST");
  const [editNote, setEditNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    api<FoodLookupItem[]>("/food-lookup")
      .then(items => { if (active) setFoods(items); })
      .catch(err => { if (active) setError(err); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    api<DayDiary>(`/me/food-diary?date=${date}`)
      .then(result => { if (active) { setDiary(result); setError(null); } })
      .catch(err => { if (active) setError(err); });
    return () => { active = false; };
  }, [date, reloadKey]);

  const loading = diary?.date !== date && !error;

  const filteredFoods = useMemo(() => {
    const q = searchKey(query);
    if (!q) return foods.slice(0, 12);
    return foods.filter(f => searchKey(f.name).includes(q)).slice(0, 12);
  }, [foods, query]);

  const selectedFood = useMemo(
    () => foods.find(f => f.id === selectedFoodId) ?? null,
    [foods, selectedFoodId],
  );

  const preview = useMemo(() => {
    if (!selectedFood) return null;
    const g = Number(grams);
    if (!Number.isFinite(g) || g <= 0) return null;
    const factor = g / 100;
    return {
      kcal: selectedFood.kcalPer100g * factor,
      protein: selectedFood.proteinPer100g * factor,
      carb: selectedFood.carbohydratePer100g * factor,
      fat: selectedFood.fatPer100g * factor,
    };
  }, [selectedFood, grams]);

  async function addEntry(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedFood) {
      setError(new Error("Vui lòng chọn một thực phẩm từ danh sách tìm kiếm."));
      return;
    }
    const g = Number(grams);
    if (!Number.isFinite(g) || g <= 0 || g > 5000) {
      setError(new Error("Khẩu phần phải lớn hơn 0 và không vượt quá 5000 g."));
      return;
    }
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      await api<DiaryEntry>("/me/food-diary", "POST", {
        date,
        mealSlot,
        foodLookupId: selectedFood.id,
        quantityGrams: g,
        note: note.trim() || undefined,
      });
      setNotice(`Đã ghi ${selectedFood.name} (${num.format(g)} g) vào ${slotMeta[mealSlot].label.toLowerCase()}.`);
      setNote("");
      setReloadKey(k => k + 1);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const hasMealPlanEntries = (diary?.entries ?? []).some(e => e.sourceType === "MEAL_PLAN");

  async function importFromMealPlan() {
    if (hasMealPlanEntries && !window.confirm(
      `Thay thế các món đã ghi nhanh từ thực đơn ngày ${fullDate(date)} bằng thực đơn mới nhất?\nCác món bạn tự thêm thủ công vẫn được giữ nguyên.`,
    )) {
      return;
    }
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      const updated = await api<DayDiary>("/me/food-diary/import-meal-plan", "POST", { date });
      setDiary(updated);
      setNotice(hasMealPlanEntries
        ? `Đã đồng bộ lại các món từ thực đơn đã lưu ngày ${fullDate(date)}.`
        : `Đã ghi nhanh các món từ thực đơn đã lưu ngày ${fullDate(date)}.`);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  function startEdit(entry: DiaryEntry) {
    setEditingId(entry.id);
    setEditQty(String(entry.quantityValue));
    setEditSlot(entry.mealSlot);
    setEditNote(entry.note ?? "");
    setError(null);
    setNotice("");
  }

  async function saveEdit(entryId: string) {
    const qty = Number(editQty);
    if (!Number.isFinite(qty) || qty <= 0 || qty > 5000) {
      setError(new Error("Khẩu phần phải lớn hơn 0 và không vượt quá 5000."));
      return;
    }
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      await api<DiaryEntry>(`/me/food-diary/${entryId}`, "PATCH", {
        mealSlot: editSlot,
        quantityValue: qty,
        note: editNote.trim(),
      });
      setEditingId(null);
      setNotice("Đã cập nhật bản ghi nhật ký ăn uống.");
      setReloadKey(k => k + 1);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function removeEntry(entryId: string) {
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      await api(`/me/food-diary/${entryId}`, "DELETE");
      if (editingId === entryId) setEditingId(null);
      setNotice("Đã xóa bản ghi khỏi nhật ký.");
      setReloadKey(k => k + 1);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const metrics = profile?.metrics;
  const totals = diary?.totals ?? { kcal: 0, proteinG: 0, carbohydrateG: 0, fatG: 0 };
  const remaining = metrics ? metrics.targetKcal - totals.kcal : null;

  return (
    <div className="diary-screen">
      <div className="diary-toolbar panel">
        <div className="diary-date-nav">
          <button type="button" className="icon-btn" aria-label="Ngày trước"
            onClick={() => setDate(d => shiftDate(d, -1))}>
            <Icon name="chevron_left" />
          </button>
          <label className="date-control">
            <Icon name="calendar_today" />{fullDate(date)}<Icon name="chevron_right" />
            <input aria-label="Chọn ngày nhật ký" type="date" min="0001-01-01" max="9999-12-31" value={date}
              onChange={e => { if (e.target.validity.valid && e.target.value) setDate(e.target.value); }} />
          </label>
          <button type="button" className="icon-btn" aria-label="Ngày sau"
            onClick={() => setDate(d => shiftDate(d, 1))}>
            <Icon name="chevron_right" />
          </button>
          <button type="button" className="text-button" onClick={() => setDate(vietnamDate.format(new Date()))}>
            Hôm nay
          </button>
        </div>
        <button type="button" className="secondary-btn" disabled={busy} onClick={importFromMealPlan}>
          <Icon name="zap" />{hasMealPlanEntries ? "Đồng bộ lại từ thực đơn" : "Ghi nhanh từ thực đơn đã lưu"}
        </button>
      </div>

      <Notice error={error} />
      {notice && <div className="notice" role="status">{notice}</div>}

      <section className="panel diary-summary-bar" aria-label="Tổng hợp thực nạp trong ngày">
        <div className="intake-kpi-grid">
          <div className="intake-kpi">
            <span>Đã nạp thực tế</span>
            <strong>{num.format(totals.kcal)} <small>kcal</small></strong>
          </div>
          <div className="intake-kpi">
            <span>Mục tiêu ngày</span>
            <strong>{metrics ? num.format(metrics.targetKcal) : "—"} <small>kcal</small></strong>
          </div>
          <div className="intake-kpi" data-over={remaining != null && remaining < 0}>
            <span>{remaining != null && remaining < 0 ? "Vượt mục tiêu" : "Còn lại"}</span>
            <strong>{remaining != null ? num.format(Math.abs(remaining)) : "—"} <small>kcal</small></strong>
          </div>
        </div>
        <div className="intake-macros">
          <span>Protein: <b>{num.format(totals.proteinG)} g</b>{metrics ? ` / ${num.format(metrics.proteinG)} g` : ""}</span>
          <span>Carb: <b>{num.format(totals.carbohydrateG)} g</b>{metrics ? ` / ${num.format(metrics.carbohydrateG)} g` : ""}</span>
          <span>Fat: <b>{num.format(totals.fatG)} g</b>{metrics ? ` / ${num.format(metrics.fatG)} g` : ""}</span>
        </div>
      </section>

      <div className="diary-grid">
        <section className="panel diary-add-panel">
          <h2><Icon name="add" />Thêm thực phẩm đã ăn</h2>
          <form onSubmit={addEntry} className="diary-form">
            <label className="field">
              <span>{foods.length > 0 ? `Tìm món trong danh mục (${foods.length} thực phẩm)` : "Tìm món trong danh mục"}</span>
              <input value={query} onChange={e => setQuery(e.target.value)}
                placeholder="Gõ tên món (có dấu hoặc không dấu), ví dụ: phở, cơm trắng, trứng..." />
            </label>

            <div className="diary-food-list" role="listbox" aria-label="Kết quả tìm kiếm thực phẩm">
              {filteredFoods.map(food => {
                const active = food.id === selectedFoodId;
                return (
                  <button key={food.id} type="button" role="option" aria-selected={active}
                    className={`diary-food-option${active ? " selected" : ""}`}
                    onClick={() => setSelectedFoodId(food.id)}>
                    <FoodThumb url={food.imageUrl} alt={food.name} />
                    <span className="diary-food-info">
                      <strong>{food.name}</strong>
                      <small>{food.preparationState} · {num.format(food.kcalPer100g)} kcal / 100 g</small>
                    </span>
                  </button>
                );
              })}
              {filteredFoods.length === 0 && <p className="muted">Không tìm thấy thực phẩm khớp từ khóa.</p>}
            </div>

            {selectedFood && (
              <div className="diary-selected-card">
                <FoodThumb url={selectedFood.imageUrl} alt={selectedFood.name} />
                <div>
                  <strong>{selectedFood.name}</strong>
                  <small>{selectedFood.preparationState} · {num.format(selectedFood.kcalPer100g)} kcal/100g</small>
                  {preview && (
                    <p className="diary-preview-macros">
                      Ước tính: <b>{num.format(preview.kcal)} kcal</b> · P {num.format(preview.protein)}g · C {num.format(preview.carb)}g · F {num.format(preview.fat)}g
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="diary-form-row">
              <label className="field">
                <span>Bữa ăn</span>
                <select value={mealSlot} onChange={e => setMealSlot(e.target.value as DiaryMealSlot)}>
                  {slotOrder.map(s => <option key={s} value={s}>{slotMeta[s].label}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Khẩu phần (gam)</span>
                <input type="number" min="1" max="5000" step="any" value={grams}
                  onChange={e => setGrams(e.target.value)} required />
              </label>
            </div>

            <label className="field">
              <span>Ghi chú (tùy chọn)</span>
              <input value={note} maxLength={280} onChange={e => setNote(e.target.value)}
                placeholder="Ví dụ: ít dầu, không đường..." />
            </label>

            <button type="submit" className="primary-btn" disabled={busy || !selectedFood}>
              {busy ? "Đang lưu..." : "Ghi vào nhật ký"}
            </button>
          </form>
        </section>

        <section className="panel diary-entries-panel">
          <div className="panel-heading">
            <h2><Icon name="diary" />Nhật ký ngày {fullDate(date)}</h2>
            <span className="muted">{diary ? `${diary.entryCount} món đã ghi` : ""}</span>
          </div>

          {loading && <p role="status" className="muted">Đang tải nhật ký ăn uống…</p>}

          {!loading && diary && diary.entryCount === 0 && (
            <div className="track-empty">
              <p>Chưa có bản ghi thực phẩm nào cho ngày {fullDate(date)}.</p>
              <small>Thêm món ở khung bên trái hoặc bấm &ldquo;Ghi nhanh từ thực đơn đã lưu&rdquo;.</small>
            </div>
          )}

          {!loading && diary && diary.entryCount > 0 && (
            <div className="diary-slots">
              {slotOrder.map(slot => {
                const items = diary.entries.filter(e => e.mealSlot === slot);
                if (items.length === 0) return null;
                const slotKcal = items.reduce((sum, item) => sum + item.kcal, 0);
                return (
                  <div key={slot} className="diary-slot-group">
                    <div className="diary-slot-header">
                      <span className="slot-name"><Icon name={slotMeta[slot].icon} />{slotMeta[slot].label}</span>
                      <strong>{num.format(slotKcal)} kcal</strong>
                    </div>
                    <ul className="diary-entry-list">
                      {items.map(entry => (
                        <li key={entry.id} className="diary-entry-row">
                          {editingId === entry.id ? (
                            <div className="diary-edit-box">
                              <strong>{entry.itemName}</strong>
                              <div className="diary-form-row">
                                <label className="field">
                                  <span>Bữa ăn</span>
                                  <select value={editSlot} onChange={e => setEditSlot(e.target.value as DiaryMealSlot)}>
                                    {slotOrder.map(s => <option key={s} value={s}>{slotMeta[s].label}</option>)}
                                  </select>
                                </label>
                                <label className="field">
                                  <span>{entry.unit === "GRAM" ? "Khẩu phần (g)" : "Số khẩu phần"}</span>
                                  <input type="number" min="0.1" max="5000" step="any" value={editQty}
                                    onChange={e => setEditQty(e.target.value)} />
                                </label>
                              </div>
                              <label className="field">
                                <span>Ghi chú</span>
                                <input value={editNote} maxLength={280} onChange={e => setEditNote(e.target.value)} />
                              </label>
                              <div className="diary-row-actions">
                                <button type="button" className="primary-btn" disabled={busy}
                                  onClick={() => saveEdit(entry.id)}>Lưu</button>
                                <button type="button" className="text-button" onClick={() => setEditingId(null)}>Hủy</button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <FoodThumb url={entry.imageUrl ?? (entry.recipeId ? recipeImageUrl(entry.recipeId) : null)} alt={entry.itemName} />
                              <div className="diary-entry-main">
                                <strong>{entry.itemName}</strong>
                                <small>
                                  {num.format(entry.quantityValue)} {entry.unit === "GRAM" ? "g" : "phần"}
                                  {" · "}P {num.format(entry.proteinG)}g · C {num.format(entry.carbohydrateG)}g · F {num.format(entry.fatG)}g
                                  {entry.sourceType === "MEAL_PLAN" ? " · Từ thực đơn" : ""}
                                </small>
                                {entry.note && <small className="diary-entry-note">Ghi chú: {entry.note}</small>}
                              </div>
                              <div className="diary-entry-right">
                                <b>{num.format(entry.kcal)} kcal</b>
                                <div className="diary-row-actions">
                                  <button type="button" className="text-button" onClick={() => startEdit(entry)}>Sửa</button>
                                  <button type="button" className="text-button checklist-delete" disabled={busy}
                                    onClick={() => removeEntry(entry.id)}>Xóa</button>
                                </div>
                              </div>
                            </>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
