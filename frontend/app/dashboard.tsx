"use client";

import { useEffect, useState, type ReactNode } from "react";
import { api, type DayDiary, type DiarySummary, type ProfileView } from "../lib/api";
import { recipeImageUrl } from "../lib/recipe-images";
import { BotAvatar, Icon, Notice } from "./components";
import { mealIcons, mealLabels, planDays, type Plan, type PlanDay } from "./meal-plan";
import { calendarRange, shiftDate, vietnamDate } from "./meal-calendar";
import type { CalendarDay } from "./manual-meal-editor";
import { Checklist } from "./checklist";
import { MetricTracker } from "./metric-tracker";
import { ProductTour } from "./product-tour";

const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
const fullDate = (date: string) => date.split("-").reverse().join("/");
const slots = Object.keys(mealLabels) as (keyof typeof mealLabels)[];

function MealDishCard({
  slot,
  slotIndex,
  items,
  onOpen,
}: {
  slot: keyof typeof mealLabels;
  slotIndex: number;
  items: { recipeId: string; recipeName: string }[];
  onOpen: () => void;
}) {
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = items.length;
  const activeIdx = count > 0 ? step % count : 0;

  useEffect(() => {
    if (count <= 1 || paused) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let intervalId: ReturnType<typeof setInterval> | undefined;
    const delayId = setTimeout(() => {
      setStep(s => (s + 1) % count);
      intervalId = setInterval(() => setStep(s => (s + 1) % count), 3200);
    }, 3200 + slotIndex * 900);
    return () => {
      clearTimeout(delayId);
      if (intervalId) clearInterval(intervalId);
    };
  }, [count, paused, slotIndex]);

  return (
    <button
      type="button"
      onClick={onOpen}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <span className="dish-frame" aria-hidden="true">
        {count === 0 ? (
          <span className="dish-empty-state"><Icon name={mealIcons[slot]} /></span>
        ) : (
          <>
            {items.map((item, idx) => {
              const src = recipeImageUrl(item.recipeId);
              const isCurrent = idx === activeIdx;
              return src ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={item.recipeId}
                  src={src}
                  alt=""
                  loading="lazy"
                  className={isCurrent ? "dish-slide active" : "dish-slide"}
                />
              ) : (
                <span key={item.recipeId} className={isCurrent ? "dish-slide dish-empty-state active" : "dish-slide dish-empty-state"}>
                  <Icon name={mealIcons[slot]} />
                </span>
              );
            })}
            {count > 1 && (
              <span className="dish-dots">
                {items.map((item, idx) => (
                  <i key={item.recipeId} data-active={idx === activeIdx} />
                ))}
              </span>
            )}
          </>
        )}
      </span>
      <span className="slot-name"><Icon name={mealIcons[slot]} />{mealLabels[slot]}</span>
      {items.map((item, idx) => (
        <strong key={item.recipeId} className={count > 1 && idx === activeIdx ? "dish-name-active" : undefined}>
          {item.recipeName}
        </strong>
      ))}
    </button>
  );
}

function tourSeenKey(accountId: string) {
  return `nutriplan-tour-seen:${accountId}`;
}

function readTourSeen(accountId: string): boolean {
  try {
    return typeof window !== "undefined" && localStorage.getItem(tourSeenKey(accountId)) === "1";
  } catch {
    return true;
  }
}

export function Dashboard({ accountId, view, edit, openMeals, openDiary, openChat, openMetrics, header, account, onSave }: {
  accountId: string;
  view: ProfileView | null;
  edit: () => void;
  openMeals: (date?: string, dayCount?: 1 | 7) => void;
  openDiary: (date: string) => void;
  openChat: (draft: string) => void;
  openMetrics: () => void;
  header: ReactNode;
  account: ReactNode;
  onSave: (profile: ProfileView) => void;
}) {
  const [today, setToday] = useState(() => vietnamDate.format(new Date()));
  const [selected, setSelected] = useState("");
  const [latest, setLatest] = useState<PlanDay[]>();
  const [calendar, setCalendar] = useState<{start:string; days:PlanDay[]; error?:unknown}>();
  const [diary, setDiary] = useState<DayDiary | { date: string; failed: true }>();
  const [diarySummary, setDiarySummary] = useState<DiarySummary | { endDate: string; failed: true }>();
  const [intakeAttempt, setIntakeAttempt] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourRun, setTourRun] = useState(0);
  const [tourSeen, setTourSeen] = useState(() => readTourSeen(accountId));

  function markTourSeen() {
    setTourSeen(true);
    try { localStorage.setItem(tourSeenKey(accountId), "1"); } catch { /* ignore */ }
  }
  function startTour() {
    markTourSeen();
    setTourRun(r => r + 1);
    setTourOpen(true);
  }
  const metrics = view?.metrics;
  const date = selected || today;
  const start = calendarRange(date, 7).startDate;
  const weekEnd = shiftDate(start, 6);
  const week = Array.from({length:7}, (_,i) => shiftDate(start,i));
  const current = calendar?.start === start ? calendar : undefined;
  const days = current?.days ?? [];
  const day = days.find(d => d.date === date);
  const target = day ? day.targetKcal : metrics?.targetKcal;

  useEffect(() => {
    const tick = () => setToday(vietnamDate.format(new Date()));
    const timer = setInterval(tick, 30000);
    window.addEventListener("focus", tick);
    return () => { clearInterval(timer); window.removeEventListener("focus", tick); };
  }, []);
  useEffect(() => {
    let active = true;
    api<Plan | undefined>("/meal-plans/latest")
      .then(plan => { if (active) setLatest(plan ? planDays(plan) : []); })
      .catch(() => { if (active) setLatest([]); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!latest) return;
    let active = true;
    api<CalendarDay[]>("/meal-plans/calendar?startDate=" + start + "&dayCount=7")
      .then(entries => {
        if (active) setCalendar({ start, days: entries.map(entry => entry.saved.day) });
      }).catch(error => {
        if (active) setCalendar({ start, days: latest, error });
      });
    return () => { active = false; };
  }, [start, latest, attempt]);
  useEffect(() => {
    let active = true;
    api<DayDiary>(`/me/food-diary?date=${date}`)
      .then(result => { if (active) setDiary(result); })
      .catch(() => { if (active) setDiary({ date, failed: true }); });
    return () => { active = false; };
  }, [date, intakeAttempt]);
  useEffect(() => {
    let active = true;
    api<DiarySummary>(`/me/food-diary/summary?endDate=${weekEnd}&days=7`)
      .then(result => { if (active) setDiarySummary(result); })
      .catch(() => { if (active) setDiarySummary({ endDate: weekEnd, failed: true }); });
    return () => { active = false; };
  }, [weekEnd, intakeAttempt]);

  function selectDay(day: string) {
    setSelected(day === today ? "" : day);
  }
  function retryIntake() {
    setDiary(undefined);
    setDiarySummary(undefined);
    setIntakeAttempt(count => count + 1);
  }
  const diaryError = diary?.date === date && "failed" in diary;
  const currentDiary = diary?.date === date && "totals" in diary ? diary : null;
  const actualTotals = currentDiary?.entryCount ? currentDiary.totals : null;
  const actualKcal = actualTotals?.kcal;
  const remainingKcal = target != null && actualKcal != null ? target - actualKcal : null;
  const macros = [
    ["Đạm", actualTotals?.proteinG, metrics?.proteinG],
    ["Carb", actualTotals?.carbohydrateG, metrics?.carbohydrateG],
    ["Chất béo", actualTotals?.fatG, metrics?.fatG],
  ] as const;
  const summaryError = diarySummary?.endDate === weekEnd && "failed" in diarySummary;
  const chartSeries = diarySummary?.endDate === weekEnd && "series" in diarySummary ? diarySummary.series : [];
  const chartMax = Math.max(target ?? 0, ...chartSeries.map(item => item.totals.kcal), 1);

  return <>
    <header className="page-heading">
      {header}
      <div className="tour-trigger-wrap">
        <button type="button" className="tour-trigger" onClick={startTour} data-fresh={!tourSeen}>
          <Icon name="help" />
          Hướng dẫn
          {!tourSeen && <i className="tour-pulse-dot" aria-hidden="true" />}
        </button>
        {!tourSeen && !tourOpen && (
          <div className="tour-nudge" role="status">
            <button type="button" className="tour-nudge-open" onClick={startTour}>
              Mới dùng NutriPlan? Xem hướng dẫn 30 giây →
            </button>
            <button type="button" className="tour-nudge-dismiss" aria-label="Ẩn gợi ý hướng dẫn" onClick={markTourSeen}>
              ×
            </button>
          </div>
        )}
      </div>
      {account}
    </header>
    <ProductTour key={tourRun} open={tourOpen} onClose={() => setTourOpen(false)} />
    <div className="overview">
      <section className="panel overview-intake" aria-label="Thực nạp trong ngày">
        <div className="intake-day">
          <div className="panel-heading">
            <h2>Thực nạp trong ngày</h2>
            <label className="intake-date">
              {fullDate(date)} <Icon name="chevron_right" />
              <input aria-label="Ngày thực đơn" type="date" min="0001-01-01" max="9999-12-31" value={date}
                onChange={e => { if (e.target.validity.valid && e.target.value) selectDay(e.target.value); }}/>
            </label>
          </div>
          <div className="intake-total" aria-live="polite">
            <strong>{actualKcal == null ? "—" : number.format(actualKcal)}</strong>
            <span>{target != null && "/ " + number.format(target) + " "}kcal</span>
          </div>
          {target != null && target > 0 && <progress aria-label="Năng lượng đã nạp so với mục tiêu" max={target} value={actualKcal ?? 0} />}
          <div className="intake-status">
            {diaryError ? <button className="text-button" onClick={retryIntake}>Tải lại nhật ký</button>
              : !currentDiary ? "Đang tải nhật ký…"
              : !actualTotals ? "Chưa ghi món ăn trong ngày."
              : remainingKcal == null ? "Đã ghi " + currentDiary.entryCount + " mục"
              : (remainingKcal < 0 ? "Vượt mục tiêu " : "Còn lại ") + number.format(Math.abs(remainingKcal)) + " kcal"}
          </div>
          <dl className="day-macros">
            {macros.map(([label, amount, goal]) => <div key={label}>
              <dt>{label}</dt>
              <dd>{amount == null ? "—" : number.format(amount)}{goal != null && <small> / {number.format(goal)}</small>} g</dd>
            </div>)}
          </dl>
          <button className="primary" onClick={() => openDiary(date)}><Icon name="add"/>Ghi nhật ký ăn</button>
        </div>
        <div className="intake-chart">
          <div className="intake-chart-head">
            <h2>Thực nạp tuần <small>(kcal)</small></h2>
            <div className="week-controls">
              <button aria-label="Tuần trước" onClick={() => selectDay(shiftDate(date,-7))}><Icon name="chevron_left"/></button>
              <button aria-label="Xem thực nạp hôm nay" onClick={() => setSelected("")}>Hôm nay</button>
              <button aria-label="Tuần sau" onClick={() => selectDay(shiftDate(date,7))}><Icon name="chevron_right"/></button>
            </div>
          </div>
          <div className="intake-bars" role="group" aria-label="Biểu đồ thực nạp theo tuần">
            {week.map((d, i) => {
              const item = chartSeries.find(entry => entry.date === d);
              const kcal = item?.entryCount ? item.totals.kcal : null;
              const saved = days.some(entry => entry.date === d);
              const value = kcal == null ? "Chưa có dữ liệu" : number.format(kcal) + " kcal";
              return <button key={d} type="button" className="intake-bar-col"
                aria-pressed={date === d} aria-current={d === today ? "date" : undefined}
                aria-label={fullDate(d) + ": " + value + (saved ? " · Có thực đơn" : "")}
                onClick={() => selectDay(d)}>
                <span className="intake-bar-val">{kcal == null ? "—" : Math.round(kcal)}</span>
                <span className="intake-bar-track">
                  <span className="intake-bar-fill" style={{ height: ((kcal ?? 0) / chartMax) * 100 + "%" }} />
                </span>
                <b>{["T2","T3","T4","T5","T6","T7","CN"][i]}</b>
                <span className="intake-bar-day">{fullDate(d).slice(0,5)}</span>
                <i data-saved={saved}/>
              </button>;
            })}
          </div>
          {summaryError && <button className="text-button" onClick={retryIntake}>Tải lại biểu đồ tuần</button>}
          {!summaryError && !chartSeries.length && <small role="status">Đang tải biểu đồ…</small>}
          {days.some(entry => week.includes(entry.date)) && <small className="week-note">Có thực đơn</small>}
        </div>
      </section>
      <div className="dashboard-column">
        <section className="panel overview-meals">
          <div className="panel-heading">
            <h2 aria-label={"Thực đơn dự kiến ngày " + fullDate(date)}><Icon name="restaurant_menu"/>Thực đơn dự kiến</h2>
            <button className="text-button" onClick={() => openMeals(date,7)}>Mở lịch{days.length === 7 && " · 7 ngày đã lưu"} →</button>
          </div>
          {current?.error != null && <><Notice error={current.error}/><button className="text-button" onClick={() => { setCalendar(undefined); setAttempt(attempt+1); }}>Tải lại lịch</button></>}
          {day && <div className="dish-grid" key={date}>
            {slots.map((slot, slotIndex) => {
              const meal = day?.meals.find(m => m.slot === slot);
              return (
                <MealDishCard
                  key={`${date}-${slot}`}
                  slot={slot}
                  slotIndex={slotIndex}
                  items={meal?.items ?? []}
                  onOpen={() => openMeals(date, 1)}
                />
              );
            })}
          </div>}
          <div role="status">{!current ? "Đang tải thực đơn…" : !day && !current.error ? "Chưa có thực đơn cho ngày này." : null}</div>
          {day && <div className="energy">
            <span><Icon name="local_fire_department"/><b>{number.format(day.totalKcal)} kcal</b> dự kiến</span>
            {target != null && <span><Icon name="target" />Mục tiêu <b>{number.format(target)} kcal</b></span>}
          </div>}
          {day && <p className="muted">Gợi ý mang tính tham khảo và không kiểm tra dị ứng, thực phẩm loại trừ hoặc ngân sách.</p>}
          <button className="create-meal" onClick={metrics ? () => openMeals(date,1) : edit}>
            <Icon name="auto_awesome"/>{metrics ? "Tạo thực đơn với AI" : "Cập nhật hồ sơ"}<Icon name="arrow_forward"/>
          </button>
        </section>
        {view && <MetricTracker key={today} today={today} view={view} onSave={onSave}/>}
      </div>
      <div className="dashboard-column">
        <Checklist key={today}/>
        <section className="panel" id="metrics" tabIndex={-1}>
        <div className="panel-heading">
          <h2><Icon name="monitoring" /> Chỉ số cơ bản</h2>
          <button className="text-button" onClick={view ? openMetrics : edit}>{view ? "Xem chỉ số" : "Tạo hồ sơ"}</button>
        </div>
        {metrics ? <dl className="overview-metrics">
          <div data-testid="metric-bmi"><dt><Icon name="monitor_weight" /> BMI</dt><dd>{number.format(metrics.bmi)} <small>kg/m²</small></dd></div>
          <div><dt><Icon name="local_fire_department" /> TDEE ước tính</dt><dd>{number.format(metrics.tdee)} <small>kcal/ngày</small></dd></div>
          <div><dt><Icon name="water_drop" /> Nước ước tính</dt><dd>{number.format(metrics.waterMl / 1000)} <small>lít/ngày</small></dd></div>
        </dl> : <p className="muted">
          {view && !view.adult ? "Công thức ước tính dành cho người từ 18 tuổi."
            : "Lưu hồ sơ để nhận chỉ số ước tính."}
        </p>}
      </section>
        <form className="quick-chat" onSubmit={e => { e.preventDefault(); openChat(String(new FormData(e.currentTarget).get("question")).trim()); }}>
          <input name="question" aria-label="Hỏi Greenie" placeholder="Hỏi Greenie…"/>
          <button aria-label="Mở Greenie" title="Mở Greenie"><BotAvatar size={64} /></button>
        </form>
      </div>
    </div>
  </>;
}
