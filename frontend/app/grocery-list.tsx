"use client";

import { useEffect, useMemo, useState } from "react";
import { api, type GroceryItem, type GroceryList } from "../lib/api";
import { Icon, Notice } from "./components";
import { calendarRange, shiftDate, vietnamDate } from "./meal-calendar";

const num = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
const fullDate = (date: string) => date.split("-").reverse().join("/");

function formatWeight(grams: number) {
  if (grams >= 1000) {
    return `${num.format(grams / 1000)} kg (${num.format(grams)} g)`;
  }
  return `${num.format(grams)} g`;
}

function normalizeText(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
}

function storageKey(accountId: string, startDate: string, dayCount: number) {
  return `nutriplan-grocery:${accountId}:${startDate}:${dayCount}`;
}

function readChecked(key: string): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export function GroceryListScreen({
  accountId,
  openMeals,
}: {
  accountId: string;
  openMeals: (date?: string, dayCount?: 1 | 7) => void;
}) {
  const [dayCount, setDayCount] = useState<1 | 7>(7);
  const [startDate, setStartDate] = useState(() => calendarRange(vietnamDate.format(new Date()), 7).startDate);
  const [data, setData] = useState<GroceryList | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [filter, setFilter] = useState("");
  const [hideChecked, setHideChecked] = useState(false);
  const [copied, setCopied] = useState(false);

  const key = storageKey(accountId, startDate, dayCount);
  const [checkedMap, setCheckedMap] = useState<Record<string, Record<string, boolean>>>({});
  const checked = useMemo(() => checkedMap[key] ?? readChecked(key), [checkedMap, key]);

  useEffect(() => {
    let active = true;
    api<GroceryList>(`/me/grocery-list?startDate=${startDate}&dayCount=${dayCount}`)
      .then(result => { if (active) { setData(result); setError(null); } })
      .catch(err => { if (active) setError(err); });
    return () => { active = false; };
  }, [startDate, dayCount]);

  const loading = (!data || data.startDate !== startDate || data.dayCount !== dayCount) && !error;

  function toggleItem(ingredientId: string) {
    const next = { ...checked, [ingredientId]: !checked[ingredientId] };
    setCheckedMap(prev => ({ ...prev, [key]: next }));
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* ignore storage quota */ }
  }

  function clearChecked() {
    setCheckedMap(prev => ({ ...prev, [key]: {} }));
    try { localStorage.removeItem(key); } catch { /* ignore */ }
  }

  function switchRange(nextCount: 1 | 7) {
    const today = vietnamDate.format(new Date());
    setDayCount(nextCount);
    setStartDate(nextCount === 7 ? calendarRange(today, 7).startDate : today);
  }

  const items: GroceryItem[] = useMemo(() => data?.items ?? [], [data]);
  const boughtCount = useMemo(
    () => items.filter(item => checked[item.ingredientId]).length,
    [items, checked],
  );
  const progressPct = items.length > 0 ? Math.round((boughtCount / items.length) * 100) : 0;

  const visibleItems = useMemo(() => {
    const q = normalizeText(filter.trim());
    return items.filter(item => {
      if (hideChecked && checked[item.ingredientId]) return false;
      if (!q) return true;
      return normalizeText(item.name).includes(q)
        || item.recipeNames.some(r => normalizeText(r).includes(q));
    });
  }, [items, filter, hideChecked, checked]);

  async function copyList() {
    if (!data || items.length === 0) return;
    const header = dayCount === 1
      ? `Danh sách đi chợ ngày ${fullDate(data.startDate)}`
      : `Danh sách đi chợ ${fullDate(data.startDate)} – ${fullDate(data.endDate)} (${data.daysCovered} ngày có thực đơn)`;
    const lines = items.map(item =>
      `${checked[item.ingredientId] ? "[x]" : "[ ]"} ${item.name} (${item.preparationState}): ${formatWeight(item.totalGrams)}`,
    );
    try {
      await navigator.clipboard.writeText(`${header}\n${lines.join("\n")}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError(new Error("Trình duyệt không cho phép sao chép tự động."));
    }
  }

  return (
    <div className="grocery-screen">
      <div className="diary-toolbar panel">
        <div className="diary-date-nav">
          <button type="button" className="icon-btn" aria-label={dayCount === 7 ? "Tuần trước" : "Ngày trước"}
            onClick={() => setStartDate(d => shiftDate(d, -dayCount))}>
            <span className="icon-flip"><Icon name="chevron_right" /></span>
          </button>
          <label className="date-control">
            <Icon name="calendar_today" />
            {dayCount === 1 ? fullDate(startDate) : `${fullDate(startDate)} – ${fullDate(shiftDate(startDate, 6))}`}
            <Icon name="chevron_right" />
            <input aria-label="Chọn ngày bắt đầu đi chợ" type="date" min="0001-01-01" max="9999-12-31" value={startDate}
              onChange={e => {
                if (e.target.validity.valid && e.target.value) {
                  setStartDate(dayCount === 7 ? calendarRange(e.target.value, 7).startDate : e.target.value);
                }
              }} />
          </label>
          <button type="button" className="icon-btn" aria-label={dayCount === 7 ? "Tuần sau" : "Ngày sau"}
            onClick={() => setStartDate(d => shiftDate(d, dayCount))}>
            <Icon name="chevron_right" />
          </button>
          <div className="grocery-mode-toggle" role="group" aria-label="Phạm vi ngày">
            <button type="button" className={dayCount === 1 ? "primary-btn" : "secondary-btn"}
              onClick={() => switchRange(1)}>1 ngày</button>
            <button type="button" className={dayCount === 7 ? "primary-btn" : "secondary-btn"}
              onClick={() => switchRange(7)}>7 ngày</button>
          </div>
        </div>
        <div className="grocery-actions">
          <button type="button" className="secondary-btn" disabled={items.length === 0} onClick={copyList}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
            {copied ? "Đã sao chép!" : "Sao chép danh sách"}
          </button>
        </div>
      </div>

      <Notice error={error} />

      <section className="panel grocery-summary">
        <div className="grocery-summary-top">
          <div>
            <h2><Icon name="rice_bowl" />Tổng hợp nguyên liệu cần mua</h2>
            <p className="muted">
              {data
                ? `Gom từ ${data.daysCovered}/${data.dayCount} ngày đã lưu thực đơn (${fullDate(data.startDate)}${dayCount > 1 ? ` – ${fullDate(data.endDate)}` : ""}).`
                : "Đang tải danh sách nguyên liệu…"}
            </p>
          </div>
          {items.length > 0 && (
            <div className="grocery-progress-text">
              <strong>Đã mua {boughtCount}/{items.length}</strong>
              <span>{progressPct}%</span>
            </div>
          )}
        </div>
        {items.length > 0 && (
          <div className="grocery-progress-bar" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${progressPct}%` }} />
          </div>
        )}
      </section>

      <section className="panel grocery-list-panel">
        {loading && <p role="status" className="muted">Đang gom nguyên liệu từ thực đơn đã lưu…</p>}

        {!loading && data && items.length === 0 && (
          <div className="track-empty">
            <p>Chưa có thực đơn đã lưu trong khoảng thời gian này.</p>
            <small>Hãy tạo hoặc lưu thực đơn trước để hệ thống tự động gom danh sách đi chợ theo gam.</small>
            <div style={{ marginTop: 12 }}>
              <button type="button" className="primary-btn" onClick={() => openMeals(startDate, dayCount)}>
                <Icon name="restaurant_menu" />Mở lịch thực đơn
              </button>
            </div>
          </div>
        )}

        {!loading && items.length > 0 && (
          <>
            <div className="grocery-filter-bar">
              <div className="grocery-search">
                <Icon name="search" />
                <input value={filter} onChange={e => setFilter(e.target.value)}
                  placeholder="Lọc theo tên nguyên liệu hoặc tên món..." aria-label="Lọc nguyên liệu" />
              </div>
              <label className="grocery-hide-toggle">
                <input type="checkbox" checked={hideChecked} onChange={e => setHideChecked(e.target.checked)} />
                <span>Ẩn món đã mua</span>
              </label>
              {boughtCount > 0 && (
                <button type="button" className="text-button" onClick={clearChecked}>Bỏ chọn tất cả</button>
              )}
            </div>

            {visibleItems.length === 0 ? (
              <p className="muted">Không có nguyên liệu nào phù hợp bộ lọc hiện tại.</p>
            ) : (
              <ul className="grocery-items">
                {visibleItems.map(item => {
                  const isDone = !!checked[item.ingredientId];
                  return (
                    <li key={item.ingredientId} className={`grocery-row${isDone ? " done" : ""}`}>
                      <label className="grocery-row-label">
                        <input type="checkbox" checked={isDone} onChange={() => toggleItem(item.ingredientId)} />
                        <span className="grocery-row-main">
                          <strong>{item.name}</strong>
                          <small>
                            {item.preparationState} · Dùng cho: {item.recipeNames.join(", ")}
                          </small>
                        </span>
                        <span className="grocery-weight">{formatWeight(item.totalGrams)}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </section>
    </div>
  );
}
