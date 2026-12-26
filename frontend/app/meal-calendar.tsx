"use client";

import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "../lib/api";
import { Icon, Notice } from "./components";
import { ManualMealEditor, type CalendarDay, type CalendarPlan } from "./manual-meal-editor";
import { isPending, kcal, MealCards, mealLabels, type Job, type PlanDay } from "./meal-plan";

type Review = CalendarDay & { candidate: CalendarPlan };
type Edit = { date: string; saved: CalendarPlan | null; initial?: CalendarPlan; resolveCandidateId?: string };
export type Range = { startDate: string; dayCount: 1 | 7 };

const firstDate = "0001-01-01";
const lastDate = "9999-12-31";
const lastWeekStart = "9999-12-25";
export const vietnamDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
const longDate = new Intl.DateTimeFormat("vi-VN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("vi-VN", { day: "numeric", month: "numeric", timeZone: "UTC" });
const weekday = new Intl.DateTimeFormat("vi-VN", { weekday: "short", timeZone: "UTC" });
const errors: Record<string, string> = {
  MEAL_AI_INVALID_OUTPUT: "Gợi ý nhận được chưa hợp lệ. Bạn có thể thử lại.",
  MEAL_AI_UNAVAILABLE: "Dịch vụ tạo gợi ý đang bận. Vui lòng thử lại.",
  MEAL_AI_NOT_CONFIGURED: "Tính năng tạo gợi ý chưa được cấu hình trên máy chủ.",
  MEAL_PLAN_TIMEOUT: "Hết thời gian tạo gợi ý. Bạn có thể thử lại.",
  EMPTY_MEAL_CATALOG: "Chưa có món mẫu để tạo gợi ý.",
};

function dateValue(date: string) {
  return new Date(`${date}T12:00:00Z`);
}

export function shiftDate(date: string, by: number) {
  const shifted = dateValue(date);
  shifted.setUTCDate(shifted.getUTCDate() + by);
  if (shifted.getUTCFullYear() < 1) return firstDate;
  if (shifted.getUTCFullYear() > 9999) return lastDate;
  return shifted.toISOString().slice(0, 10);
}

function mondayOf(date: string) {
  const day = dateValue(date).getUTCDay();
  return shiftDate(date, -((day + 6) % 7));
}

const lastCalendarWeekStart = mondayOf(lastWeekStart);

export function calendarRange(date: string, dayCount: Range["dayCount"]): Range {
  if (dayCount === 1) return { startDate: date, dayCount };
  return { startDate: mondayOf(date > lastWeekStart ? lastWeekStart : date), dayCount };
}

function rangeKey(range: Range) {
  return new URLSearchParams({ startDate: range.startDate, dayCount: String(range.dayCount) }).toString();
}

function dayStatus(entry?: CalendarDay) {
  return entry?.candidate ? "review" : entry ? "saved" : "empty";
}

export function MealPlanScreen({ initialRange, targetKcal, hasProfile, editProfile, openChat }: {
  initialRange?: Range;
  targetKcal?: number;
  hasProfile: boolean;
  editProfile: () => void;
  openChat: (draft: string) => void;
}) {
  const today = vietnamDate.format(new Date());
  const [range, setRange] = useState<Range>(() => calendarRange(initialRange?.startDate ?? today, initialRange?.dayCount ?? 7));
  const [selectedDate, setSelectedDate] = useState(() => initialRange?.startDate ?? today);
  const [calendar, setCalendar] = useState<{ key: string; days: CalendarDay[]; error?: unknown }>();
  const [job, setJob] = useState<Job>();
  const [jobLoaded, setJobLoaded] = useState(false);
  const [jobError, setJobError] = useState<unknown>(null);
  const [createError, setCreateError] = useState<unknown>(null);
  const [creating, setCreating] = useState(false);
  const [refreshCalendar, setRefreshCalendar] = useState(0);
  const [refreshJob, setRefreshJob] = useState(0);
  const [review, setReview] = useState<Review>();
  const [edit, setEdit] = useState<Edit>();
  const [savedDate, setSavedDate] = useState<string>();
  const reviewTrigger = useRef<HTMLElement>(null);
  const editTrigger = useRef<HTMLButtonElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const editing = useRef(false);
  const autoReview = useRef<Range | null>(null);
  const query = rangeKey(range);
  const requestKey = `${query}&refresh=${refreshCalendar}`;
  const pendingJobId = isPending(job) ? job?.jobId : undefined;

  useEffect(() => {
    let active = true;
    void api<Job | undefined>("/meal-plan-jobs/latest").then(latest => {
      if (!active) return;
      setJob(latest);
      if (latest && isPending(latest) && !initialRange) {
        setRange(calendarRange(latest.startDate, latest.dayCount));
        setSelectedDate(latest.startDate);
      }
    }).catch(error => { if (active) setJobError(error); })
      .finally(() => { if (active) setJobLoaded(true); });
    return () => { active = false; };
  }, [refreshJob, initialRange]);

  useEffect(() => {
    let active = true;
    void api<CalendarDay[]>(`/meal-plans/calendar?${query}`).then(days => {
      if (!active) return;
      setCalendar({ key: requestKey, days });
      const generation = autoReview.current;
      if (generation && rangeKey(calendarRange(generation.startDate, generation.dayCount)) === query) {
        autoReview.current = null;
        const lastJobDate = shiftDate(generation.startDate, generation.dayCount - 1);
        const conflict = days.find(day => day.candidate && day.date >= generation.startDate && day.date <= lastJobDate);
        if (conflict?.candidate && !editing.current) {
          const candidate = conflict.candidate;
          setReview(current => current ?? { ...conflict, candidate });
        }
      }
    }).catch(error => { if (active) setCalendar({ key: requestKey, days: [], error }); });
    return () => { active = false; };
  }, [query, requestKey]);

  useEffect(() => {
    if (!pendingJobId || jobError) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const current = await api<Job>(`/meal-plan-jobs/${pendingJobId}`);
        if (!active) return;
        setJob(current);
        if (isPending(current)) {
          timer = setTimeout(poll, 1000);
        } else if (current.status === "SUCCEEDED") {
          autoReview.current = current;
          setRefreshCalendar(value => value + 1);
        }
      } catch (error) {
        if (active) setJobError(error);
      }
    }
    timer = setTimeout(poll, 1000);
    return () => { active = false; clearTimeout(timer); };
  }, [pendingJobId, jobError]);

  const calendarResult = calendar?.key === requestKey ? calendar : undefined;
  const days = calendarResult?.days ?? [];
  const visibleDays = Array.from({ length: range.dayCount }, (_, offset) => {
    const date = shiftDate(range.startDate, offset);
    return { date, entry: days.find(day => day.date === date) };
  });
  const selected = days.find(day => day.date === selectedDate);
  const endDate = shiftDate(range.startDate, range.dayCount - 1);
  const lastStart = range.dayCount === 7 ? lastWeekStart : lastDate;
  const lastVisibleStart = range.dayCount === 7 ? lastCalendarWeekStart : lastDate;
  const failed = job?.status === "FAILED" || job?.status === "TIMED_OUT";
  const isWorking = creating || !!pendingJobId;
  const conflictCount = days.filter(day => day.candidate).length;

  function showRange(date: string, dayCount = range.dayCount) {
    setRange(calendarRange(date, dayCount));
    setSelectedDate(date);
    setCreateError(null);
    setSavedDate(undefined);
  }

  function selectDay(date: string) {
    setSelectedDate(date);
    setCreateError(null);
    setSavedDate(undefined);
  }

  function openReview(entry: CalendarDay, trigger: HTMLElement) {
    if (entry.candidate) {
      reviewTrigger.current = trigger;
      setReview({ ...entry, candidate: entry.candidate });
    }
  }

  function openEditor(initial?: CalendarPlan, current = selected, date = selectedDate, resolveCandidateId?: string) {
    editing.current = true;
    setSavedDate(undefined);
    setEdit({ date, saved: current?.saved ?? null, initial, resolveCandidateId });
  }

  function closeEditor(updated?: CalendarDay) {
    editing.current = false;
    if (updated) {
      setCalendar(current => current?.key === requestKey ? {
        ...current, days: [...current.days.filter(day => day.date !== updated.date), updated],
      } : current);
      setSavedDate(updated.date);
    }
    setEdit(undefined);
    requestAnimationFrame(() => (editTrigger.current ?? resultHeading.current)?.focus());
  }

  function dayButton({ date, entry }: (typeof visibleDays)[number], compact = false) {
    const status = dayStatus(entry);
    const label = status === "review" ? "Cần xem lại" : status === "saved" ? "Có thực đơn" : "Trống";
    const dayOfWeek = dateValue(date).getUTCDay();
    const statusLabel = calendarResult && !calendarResult.error ? label : "Chưa tải trạng thái";
    return <button type="button" className="meal-calendar-day" aria-current={date === today ? "date" : undefined}
      aria-label={compact ? `${weekday.format(dateValue(date))} ${shortDate.format(dateValue(date))}, ${statusLabel}` : undefined}
      aria-pressed={date === selectedDate} data-status={status} onClick={event => {
        selectDay(date);
        if (!compact && entry) openReview(entry, event.currentTarget);
      }}>
      {range.dayCount === 7
        ? <span className="calendar-weekday">{dayOfWeek === 0 ? "CN" : `T${dayOfWeek + 1}`}</span>
        : <span>{weekday.format(dateValue(date))}</span>}
      <time dateTime={date}>{shortDate.format(dateValue(date))}</time>
      {compact ? <span className="calendar-picker-status" aria-hidden="true">{status === "review" ? "Xem" : status === "saved" ? "Có món" : "–"}</span> :
        <span className="calendar-day-status">{calendarResult && !calendarResult.error ? label : "—"}</span>}
    </button>;
  }

  async function create() {
    setCreating(true);
    setCreateError(null);
    try {
      const next = await api<Job>("/meal-plan-jobs", "POST", { startDate: selectedDate, dayCount: range.dayCount });
      setJob(next);
      showRange(next.startDate, next.dayCount);
    } catch (error) {
      setCreateError(error);
    } finally {
      setCreating(false);
    }
  }

  function reloadJob() {
    setJobLoaded(false);
    setJobError(null);
    setRefreshJob(value => value + 1);
    setRefreshCalendar(value => value + 1);
  }

  return <div className="meal-calendar-page">
    <section className="panel meal-calendar" aria-labelledby="calendar-title">
      <div className="calendar-header">
        <div>
          <h2 id="calendar-title"><Icon name="calendar_today" /> Lịch thực đơn</h2>
          <p className="muted">{range.dayCount === 7 ? `${shortDate.format(dateValue(range.startDate))} – ${shortDate.format(dateValue(endDate))}/${dateValue(endDate).getUTCFullYear()}` : longDate.format(dateValue(range.startDate))}</p>
        </div>
        <div className="calendar-switch" role="group" aria-label="Chế độ xem lịch">
          {([1, 7] as const).map(count => <button type="button" key={count} aria-pressed={range.dayCount === count}
            onClick={() => showRange(selectedDate, count)}>{count} ngày</button>)}
        </div>
      </div>
      <div className="calendar-toolbar">
        <div className="calendar-navigation" role="group" aria-label="Điều hướng lịch">
          <button type="button" className="secondary calendar-arrow" aria-label={range.dayCount === 7 ? "7 ngày trước" : "Ngày trước"}
            disabled={range.startDate === firstDate} onClick={() => showRange(shiftDate(range.startDate, -range.dayCount))}><span className="calendar-previous"><Icon name="chevron_right" /></span></button>
          <button type="button" className="secondary" onClick={() => showRange(today)}>Hôm nay</button>
          <button type="button" className="secondary calendar-arrow" aria-label={range.dayCount === 7 ? "7 ngày tiếp theo" : "Ngày tiếp theo"}
            disabled={range.startDate === lastVisibleStart} onClick={() => showRange(shiftDate(range.startDate, range.dayCount))}><Icon name="chevron_right" /></button>
        </div>
        <input aria-label="Đi đến ngày" type="date" min={firstDate} max={lastDate} value={selectedDate}
          onChange={event => { if (event.currentTarget.validity.valid && event.currentTarget.value) showRange(event.currentTarget.value); }} />
      </div>
      {range.dayCount === 7 ? <>
        <div className="calendar-week-picker" role="group" aria-label="Chọn ngày trong tuần" aria-busy={!calendarResult}>
          {visibleDays.map(day => <div key={day.date}>{dayButton(day, true)}</div>)}
        </div>
        <div className="calendar-week-frame">
        <table className="calendar-week" aria-label="Thực đơn 7 ngày" aria-busy={!calendarResult}>
          <thead><tr>
            <th scope="col" aria-label="Các bữa ăn" />
            {visibleDays.map(day => <th scope="col" key={day.date}>{dayButton(day)}</th>)}
          </tr></thead>
          <tbody>{(Object.keys(mealLabels) as (keyof typeof mealLabels)[]).map(slot => <tr key={slot}>
            <th scope="row">{mealLabels[slot]}</th>
            {visibleDays.map(({ date, entry }) => {
              const meal = entry?.saved.day.meals.find(meal => meal.slot === slot);
              return <td key={date} data-status={dayStatus(entry)}>
                {meal && <button type="button" className="calendar-event" title={meal.items.map(item => item.recipeName).join(", ")}
                  onClick={event => { selectDay(date); if (entry) openReview(entry, event.currentTarget); }}>
                  {meal.items.map(item => <span key={item.recipeId}>{item.recipeName}</span>)}
                </button>}
              </td>;
            })}
          </tr>)}</tbody>
        </table>
      </div></> : <div className="calendar-single" aria-busy={!calendarResult}>{dayButton(visibleDays[0])}</div>}
      {conflictCount > 0 && <p className="calendar-review-hint">{conflictCount} ngày có gợi ý mới để so sánh.</p>}
      {!calendarResult && <p role="status">Đang tải lịch…</p>}
      <Notice error={calendarResult?.error} />
      {calendarResult?.error != null && <button className="secondary" onClick={() => setRefreshCalendar(value => value + 1)}>Tải lại lịch</button>}
    </section>

    {edit && <ManualMealEditor key={edit.date} date={edit.date} label={longDate.format(dateValue(edit.date))}
      saved={edit.saved} initial={edit.initial} resolveCandidateId={edit.resolveCandidateId} targetKcal={targetKcal}
      onCancel={() => closeEditor()} onSaved={closeEditor} />}
    <section className="panel meal-result" aria-labelledby="meal-result-heading" hidden={edit?.date === selectedDate}>
      <div className="calendar-header">
        <div>
          <h2 id="meal-result-heading" ref={resultHeading} tabIndex={-1}>{longDate.format(dateValue(selectedDate))}</h2>
          {selected && <p className="muted">{selected.saved.explanation}</p>}
          {!selected && calendarResult && !calendarResult.error && <p className="muted">Chưa có thực đơn cho ngày này.</p>}
        </div>
        {selected?.candidate && <button type="button" className="secondary" onClick={event => openReview(selected, event.currentTarget)}>So sánh thực đơn</button>}
      </div>
      {selected && <>
        <DayTotals day={selected.saved.day} />
        <MealCards meals={selected.saved.day.meals} compact showEmpty />
      </>}
      <div className="calendar-actions">
        <div>
          {targetKcal !== undefined ? <p>Mục tiêu hiện tại · <strong>{kcal.format(targetKcal)} kcal</strong>/ngày</p>
            : <p>{hasProfile ? "Cần chỉ số ước tính dành cho người trưởng thành." : "Hãy lưu hồ sơ để có mục tiêu năng lượng."}</p>}
          {range.dayCount === 7 && <p className="muted">Tạo 7 ngày từ {shortDate.format(dateValue(selectedDate))}.</p>}
          {selectedDate < today && <p className="muted">Có thể tạo gợi ý từ hôm nay trở đi.</p>}
        </div>
        <div className="calendar-action-buttons">
          {!edit && <button className="primary" ref={editTrigger} onClick={() => openEditor(selected?.saved)}
            disabled={!calendarResult || !!calendarResult.error}>
            {selected ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
            </svg> : <Icon name="add" />} {selected ? "Chỉnh thực đơn" : "Tự lập thực đơn"}</button>}
          {selected && <button className="secondary" onClick={() => openChat(`Gợi ý cách điều chỉnh thực đơn ngày ${selectedDate} theo mục tiêu của tôi.`)}>
            <Icon name="chat_bubble" /> Hỏi AI
          </button>}
          {targetKcal !== undefined ? <button className="secondary" onClick={event => { reviewTrigger.current = event.currentTarget; void create(); }}
            disabled={!jobLoaded || !!jobError || !calendarResult || !!calendarResult.error || isWorking || selectedDate < today || selectedDate > lastStart}>
            <Icon name="auto_awesome" /> {range.dayCount === 7 ? "Tạo gợi ý 7 ngày" : selected ? "Tạo gợi ý mới" : "Tạo gợi ý"}
          </button> : <button className="secondary" onClick={editProfile}>Xem hồ sơ</button>}
        </div>
      </div>
      {savedDate && <p role="status" className="manual-saved">Đã lưu thực đơn ngày {shortDate.format(dateValue(savedDate))}.</p>}
      {isWorking && !jobError && <p role="status">{job?.status === "QUEUED" ? "Đang chờ tạo gợi ý…" : "Đang tạo gợi ý…"}</p>}
      {failed && !creating && <div className="notice error" role="alert">
        {errors[job.errorCode ?? ""] ?? "Không thể tạo gợi ý. Vui lòng thử lại."}
        <small>Mã tra cứu {job.jobId}</small>
      </div>}
      <Notice error={createError ?? jobError} />
      {jobError != null && <button className="secondary" onClick={reloadJob}>Tải lại trạng thái tạo gợi ý</button>}
      <p className="muted calendar-disclaimer">Gợi ý mang tính tham khảo và không kiểm tra dị ứng, thực phẩm loại trừ hoặc ngân sách.</p>
    </section>
    {review && <CompareMenus review={review} onEdit={!edit ? () => {
      setSelectedDate(review.date);
      setReview(undefined);
      reviewTrigger.current = null;
      openEditor(review.candidate, review, review.date, review.candidate.id);
    } : undefined} onClose={() => {
      const trigger = reviewTrigger.current;
      setSelectedDate(review.date);
      setReview(undefined);
      reviewTrigger.current = null;
      requestAnimationFrame(() => {
        if (trigger?.isConnected && trigger.getClientRects().length && !trigger.matches(":disabled")) trigger.focus();
        else resultHeading.current?.focus();
      });
    }} onRefresh={() => setRefreshCalendar(value => value + 1)} />}
  </div>;
}

function DayTotals({ day }: { day: PlanDay }) {
  return <dl className="calendar-totals">
    <div><dt>Tổng ước tính</dt><dd>{kcal.format(day.totalKcal)} kcal</dd></div>
    {day.targetKcal !== null && <div><dt>Mục tiêu</dt><dd>{kcal.format(day.targetKcal)} kcal</dd></div>}
  </dl>;
}

function CompareMenus({ review, onClose, onEdit, onRefresh }: {
  review: Review; onClose: () => void; onEdit?: () => void; onRefresh: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const stale = error instanceof ApiError && error.code === "MEAL_PLAN_REVIEW_CHANGED";

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { element?.close(); };
  }, []);

  function close() {
    dialog.current?.close();
    onClose();
  }

  async function resolve(overwrite: boolean) {
    setSaving(true);
    setError(null);
    try {
      await api(`/meal-plans/calendar/${review.date}`, "PUT", { candidateId: review.candidate.id, expectedSavedId: review.saved.id, overwrite });
      onRefresh();
      close();
    } catch (error) {
      setError(error);
      if (error instanceof ApiError && error.code === "MEAL_PLAN_REVIEW_CHANGED") onRefresh();
    } finally {
      setSaving(false);
    }
  }

  return <dialog className="calendar-comparison" ref={dialog} aria-labelledby="comparison-title"
    onCancel={event => { event.preventDefault(); if (!saving) close(); }}>
    <header className="calendar-header">
      <div><h2 id="comparison-title">So sánh thực đơn</h2><p className="muted">{longDate.format(dateValue(review.date))}</p></div>
      <button type="button" className="secondary calendar-arrow" aria-label="Đóng so sánh" disabled={saving} onClick={close}><Icon name="close" /></button>
    </header>
    <div className="calendar-comparison-grid">
      {[{ label: "Thực đơn hiện tại", plan: review.saved }, { label: "Gợi ý mới", plan: review.candidate }].map(({ label, plan }) =>
        <section key={plan.id} className="calendar-comparison-menu">
          <h3>{label}</h3>
          <DayTotals day={plan.day} />
          <MealCards meals={plan.day.meals} compact />
        </section>)}
    </div>
    <footer className="calendar-comparison-footer">
      <Notice error={error} />
      <div className="calendar-action-buttons">
        <button className="secondary" disabled={saving || stale} onClick={() => void resolve(false)}>Giữ thực đơn cũ</button>
        {onEdit && <button className="secondary" disabled={saving || stale} onClick={() => { dialog.current?.close(); onEdit(); }}>Chỉnh gợi ý mới</button>}
        <button className="primary" disabled={saving || stale} onClick={() => void resolve(true)}>Dùng gợi ý mới</button>
      </div>
    </footer>
  </dialog>;
}
