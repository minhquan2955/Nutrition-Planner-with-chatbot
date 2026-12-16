"use client";

import { useEffect, useState, type ReactNode } from "react";
import { api, type ProfileView } from "../lib/api";
import { BotAvatar, Icon, Notice } from "./components";
import { mealIcons, mealLabels, planDays, type Plan, type PlanDay } from "./meal-plan";
import { calendarRange, shiftDate, vietnamDate } from "./meal-calendar";
import type { CalendarDay } from "./manual-meal-editor";
import { Checklist } from "./checklist";
import { MetricTracker } from "./metric-tracker";

const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
const fullDate = (date: string) => date.split("-").reverse().join("/");
const slots = Object.keys(mealLabels) as (keyof typeof mealLabels)[];

export function Dashboard({ view, edit, openMeals, openChat, openCatalog, openMetrics, header, account, onSave }: {
  view: ProfileView | null;
  edit: () => void;
  openMeals: (date?: string, dayCount?: 1 | 7) => void;
  openChat: (draft: string) => void;
  openCatalog: (query: string) => void;
  openMetrics: () => void;
  header: ReactNode;
  account: ReactNode;
  onSave: (profile: ProfileView) => void;
}) {
  const [today, setToday] = useState(() => vietnamDate.format(new Date()));
  const [selected, setSelected] = useState("");
  const [latest, setLatest] = useState<PlanDay[]>();
  const [calendar, setCalendar] = useState<{start:string; days:PlanDay[]; error?:unknown}>();
  const [attempt, setAttempt] = useState(0);
  const metrics = view?.metrics;
  const date = selected || latest?.[0]?.date || today;
  const start = calendarRange(date, 7).startDate;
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

  return <>
    <header className="page-heading">
      {header}
      <label className="date-control">
        <Icon name="calendar_today"/>{fullDate(date)}<Icon name="chevron_right"/>
        <input aria-label="Ngày thực đơn" type="date" min="0001-01-01" max="9999-12-31" value={date}
          onChange={e => { if (e.target.validity.valid && e.target.value) setSelected(e.target.value); }}/>
      </label>
      {account}
    </header>
    <div className="overview">
      <div className="dashboard-column">
        <section className="panel overview-meals">
          <div className="panel-heading">
            <h2 aria-label={"Thực đơn ngày " + fullDate(date)}><Icon name="restaurant_menu"/>Thực đơn trong ngày</h2>
            <button className="text-button" onClick={() => openMeals(date,7)}>Mở lịch{days.length === 7 && " · 7 ngày đã lưu"} →</button>
          </div>
          <div className="week-strip" role="group" aria-label="Ngày trong tuần">
            {week.map((d,i) => {
              const saved = days.some(entry => entry.date === d);
              return <button key={d} aria-pressed={date === d} aria-label={fullDate(d) + (saved ? " · Có thực đơn" : "")}
                onClick={() => setSelected(d)}>
                {["T2","T3","T4","T5","T6","T7","CN"][i]}<b>{Number(d.slice(-2))}</b><i data-saved={saved}/>
              </button>;
            })}
          </div>
          {current?.error != null && <><Notice error={current.error}/><button className="text-button" onClick={() => { setCalendar(undefined); setAttempt(attempt+1); }}>Tải lại lịch</button></>}
          <div className="dish-grid" key={date}>
            {slots.map(slot => {
              const meal = day?.meals.find(m => m.slot === slot);
              return <button key={slot} onClick={() => openMeals(date,1)}>
                <span className="dish-frame" aria-hidden="true"><span/></span>
                <span className="slot-name"><Icon name={mealIcons[slot]}/>{mealLabels[slot]}</span>
                {meal?.items.map(item => <strong key={item.recipeId}>{item.recipeName}</strong>)}
              </button>;
            })}
          </div>
          <div role="status">{!current ? "Đang tải thực đơn…" : !day && !current.error ? "Chưa có thực đơn cho ngày này." : null}</div>
          {(day || target != null) && <div className="energy">
            <span><Icon name="local_fire_department"/><b>{day ? number.format(day.totalKcal) : "—"} kcal</b> dự kiến</span>
            {target != null && <span><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="var(--green)" strokeWidth="2" aria-hidden="true">
              <circle cx="11" cy="13" r="9"/><circle cx="11" cy="13" r="4"/><path d="M11 13 22 2m-4 0v4h4"/>
            </svg>Mục tiêu <b>{number.format(target)} kcal</b></span>}
          </div>}
          <p className="muted">Ảnh minh họa. Gợi ý mang tính tham khảo và không kiểm tra dị ứng, thực phẩm loại trừ hoặc ngân sách.</p>
        </section>
        {view && <MetricTracker key={today} today={today} view={view} onSave={onSave}/>}
      </div>
      <div className="dashboard-column">
        <Checklist key={today}/>
        <section className="panel quick-search">
          <h2><Icon name="search"/>Tra cứu thực phẩm</h2>
          <form onSubmit={e => { e.preventDefault(); openCatalog(String(new FormData(e.currentTarget).get("food")).trim()); }}>
            <input name="food" aria-label="Tìm thực phẩm" placeholder="Tìm yến mạch, trứng, đậu phụ…"/>
            <button aria-label="Tra cứu chi tiết"><Icon name="search"/></button>
          </form>
        </section>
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
        <button className="create-meal" onClick={metrics ? () => openMeals(date,1) : edit}>
          <Icon name="auto_awesome"/>{metrics ? "Tạo thực đơn với AI" : "Cập nhật hồ sơ"}<Icon name="arrow_forward"/>
        </button>
        <form className="quick-chat" onSubmit={e => { e.preventDefault(); openChat(String(new FormData(e.currentTarget).get("question")).trim()); }}>
          <input name="question" aria-label="Hỏi Greenie" placeholder="Hỏi Greenie…"/>
          <button aria-label="Mở Greenie" title="Mở Greenie"><BotAvatar size={64} /></button>
        </form>
      </div>
    </div>
  </>;
}
