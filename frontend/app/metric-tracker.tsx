"use client";

import { useEffect, useState } from "react";
import { api, type ProfileView } from "../lib/api";
import { BellIcon, Icon, Notice, weightGoalSummary } from "./components";
import { shiftDate } from "./meal-calendar";

const metrics = {
  WEIGHT: ["Cân nặng", "kg", 500, "monitor_weight", "Ví dụ: 68,5"],
  WATER: ["Lượng nước uống", "ml", 99999, "water_drop", "Tổng ml trong ngày"],
} as const;
type Metric = keyof typeof metrics;
type Point = { metric: string; date: string; amount: number };
type Diary = { selected: string; points: Point[] };
const format = new Intl.NumberFormat("vi-VN");
const short = (date: string) => date.slice(5).split("-").reverse().join("/");

function Chart({ points, unit, select }: {
  points: Point[]; unit: string; select: (date: string) => void;
}) {
  const start = points[0].date;
  const span = (Date.parse(points.at(-1)!.date) - Date.parse(start)) / 86400000;
  const ticks = Math.min(span, 3);
  const values = points.map(point => point.amount);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const margin = Math.max((max - min) * .2, unit === "kg" || unit === "giờ" ? .1 : 1);
  const low = Math.max(0, min - margin);
  const high = max + margin;
  const coords = points.map(({date, amount}) => ({
    x: (Date.parse(date) - Date.parse(start)) / 86400000 / span * 100,
    y: 100 * (high - amount) / (high - low),
  }));
  const line = coords.map(({x,y}) => x + "," + y).join(" ");
  return <div className="trend">
    <div className="trend-scale">{[high, (low + high) / 2, low].map(value =>
      <span key={value}>{format.format(+value.toFixed(2))}</span>)}</div>
    <div className="trend-plot">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="fillTrend" x2="0" y2="1">
          <stop stopColor="var(--accent)" stopOpacity=".42"/><stop offset="1" stopColor="var(--accent)" stopOpacity=".04"/>
        </linearGradient></defs>
        <polygon points={coords[0].x + ",100 " + line + " " + coords.at(-1)!.x + ",100"} fill="url(#fillTrend)" />
        <polyline points={line} fill="none" stroke="var(--accent)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
      </svg>
      {points.map(({date, amount}, i) => {
        const label = short(date) + " · " + format.format(amount) + " " + unit;
        return <button type="button" key={date} aria-label={label} title={label}
          style={{left: coords[i].x + "%", top: coords[i].y + "%"}} onClick={() => select(date)}/>;
      })}
      <div className="trend-dates">{Array.from({length: ticks + 1}, (_,i) => {
        const offset = Math.round(span * i / ticks);
        return <span key={i} style={{left: offset / span * 100 + "%"}}>{short(shiftDate(start, offset))}</span>;
      })}</div>
    </div>
  </div>;
}

export function MetricTracker({ today, view, onSave }: {
  today: string; view: ProfileView; onSave: (profile: ProfileView) => void;
}) {
  const [diary, setDiary] = useState<Diary>();
  const [error, setError] = useState<unknown>();
  const [pending, setPending] = useState(false);
  const [days, setDays] = useState(28);
  const [date, setDate] = useState(today);
  const [draft, setDraft] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    api<Diary>("/me/metric-history").then(data => { if (active) setDiary(data); })
      .catch(e => { if (active) setError(e); });
    return () => { active = false; };
  }, [attempt]);
  const metric: Metric = diary?.selected === "WATER" ? "WATER" : "WEIGHT";
  const [label, unit, max, , placeholder] = metrics[metric];
  const start = shiftDate(today, 1-days);
  const points = diary?.points.filter(p => p.metric === metric && p.date >= start) ?? [];
  const current = points.find(p => p.date === date);
  const recorded = points.some(p => p.date === today);
  const latest = points.at(-1);
  const goalInfo = metric === "WEIGHT" ? weightGoalSummary(view) : null;
  function choose(day: string) {
    setDate(day); setDraft(undefined); setError(undefined);
  }
  async function changeMetric(next: Metric) {
    if (!diary) return;
    setPending(true); setError(undefined);
    try {
      await api("/me/tracked-metric", "PUT", { metric: next });
      setDiary({ ...diary, selected: next }); choose(today);
    } catch (e) { setError(e); }
    finally { setPending(false); }
  }
  async function save() {
    if (!diary || pending) return;
    const point = { metric, date, amount: Number(draft ?? current?.amount) };
    setPending(true); setError(undefined);
    try {
      const profile = await api<ProfileView>("/me/metric-history", "PUT", { ...point, profileVersion: view.version });
      onSave(profile);
      setDiary({ ...diary, points: [...diary.points.filter(p => p !== current), point].sort((a,b) => a.date.localeCompare(b.date)) });
      setDraft(undefined);
    } catch (e) { setError(e); }
    finally { setPending(false); }
  }
  function addWater(delta: number) {
    const base = Number(draft ?? current?.amount ?? 0);
    const next = Math.min(max, (Number.isFinite(base) ? base : 0) + delta);
    setDraft(String(next));
  }
  return <section className="panel tracker">
    <div className="panel-heading"><h2><Icon name="monitor_weight"/>Theo dõi sức khỏe</h2>
      <select aria-label="Khoảng thời gian" value={days} disabled={pending} onChange={e => { setDays(+e.target.value); choose(today); }}>
        <option value={7}>7 ngày</option><option value={14}>2 tuần</option><option value={28}>4 tuần</option>
      </select>
    </div>
    <Notice error={error}/>
    {!diary ? error ? <button className="text-button" onClick={() => { setError(undefined); setAttempt(attempt+1); }}>Thử lại</button>
      : <p role="status">Đang tải nhật ký…</p> : <>
      <div className="track-choice">
        <div className="track-tabs" role="group" aria-label="Chỉ số theo dõi">
          {(Object.entries(metrics) as [Metric, (typeof metrics)[Metric]][]).map(([id, [name, , , icon]]) => (
            <button
              key={id}
              type="button"
              aria-pressed={metric === id}
              disabled={pending}
              onClick={() => { if (metric !== id) void changeMetric(id); }}
            >
              <Icon name={icon} />
              {name}
            </button>
          ))}
        </div>
        {latest && <strong>{format.format(latest.amount)} {unit} · {short(latest.date)}</strong>}
      </div>
      <div className="reminder" data-due={!recorded} role="status">
        {recorded ? <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M4 12l5 5L20 6" />
        </svg> : <BellIcon />}
        {recorded ? "Đã ghi " + label.toLowerCase() + " hôm nay." : "Bạn chưa ghi " + label.toLowerCase() + " hôm nay."}
      </div>
      {goalInfo && goalInfo.goal !== "MAINTAIN" && (
        <div className="weight-goal-banner compact" data-reached={goalInfo.reached}>
          <div className="weight-goal-head">
            <span>Mục tiêu cân nặng</span>
            <strong>{format.format(goalInfo.currentKg)} kg → {format.format(goalInfo.targetKg)} kg</strong>
          </div>
          {goalInfo.reached ? (
            <p>Bạn đã đạt mục tiêu {format.format(goalInfo.targetKg)} kg!</p>
          ) : (
            <p>
              Còn <b>{format.format(Number(goalInfo.remainingKg.toFixed(1)))} kg</b>
              {goalInfo.estimatedWeeks != null && <> · Dự kiến ~<b>{goalInfo.estimatedWeeks} tuần</b></>}
            </p>
          )}
        </div>
      )}
      {points.length > 1 ? <Chart key={metric + days + points.length} points={points} unit={unit} select={choose}/> :
        <p className="track-empty">{latest ? "Ghi thêm một ngày để xem xu hướng." : "Nhập số liệu của ít nhất hai ngày để xem biểu đồ."}</p>}
      <form onSubmit={e => { e.preventDefault(); void save(); }}>
        <fieldset disabled={pending}>
          <input aria-label="Ngày ghi" type="date" min={start} max={today} required value={date} onChange={e => choose(e.target.value)}/>
          <label className="amount-input"><input aria-label={label + " (" + unit + ")"} placeholder={placeholder} type="number" inputMode="decimal"
            min={metric === "WEIGHT" ? .01 : 0} max={max} step={metric === "WATER" ? 1 : .01}
            required value={draft ?? current?.amount ?? ""} onChange={e => setDraft(e.target.value)}/><span>{unit}</span></label>
          <button className="primary" disabled={!!current && draft === undefined}>{pending ? "Đang lưu…" : current ? "Cập nhật" : "Ghi lại"}</button>
        </fieldset>
        <div className="track-date-nav" role="group" aria-label="Chọn nhanh ngày ghi chỉ số">
          <button type="button" disabled={pending || date <= start} onClick={() => choose(shiftDate(date, -1))}>
            <span className="icon-flip"><Icon name="chevron_right" /></span>Ngày trước
          </button>
          <button type="button" aria-pressed={date === today}
            disabled={pending || date === today}
            onClick={() => choose(today)}>
            Hôm nay
          </button>
          <button type="button" disabled={pending || date >= today} onClick={() => choose(shiftDate(date, 1))}>
            Ngày sau<Icon name="chevron_right" />
          </button>
          {metric === "WATER" && (
            <span className="track-quick-add">
              {[250, 500].map(delta => (
                <button key={delta} type="button" disabled={pending} onClick={() => addWater(delta)}>
                  +{delta} ml
                </button>
              ))}
            </span>
          )}
        </div>
        {metric === "WEIGHT" && date === today && <small>Ghi cân nặng hôm nay cũng cập nhật hồ sơ và chỉ số ước tính.</small>}
      </form>
    </>}
  </section>;
}
