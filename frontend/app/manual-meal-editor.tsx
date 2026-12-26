"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, ApiError } from "../lib/api";
import { searchKey } from "../lib/vietnamese-search";
import { Icon, Notice } from "./components";
import { kcal, MealCards, mealIcons, mealLabels, type PlanDay } from "./meal-plan";

export type CalendarPlan = { id: string; day: PlanDay; explanation: string };
export type CalendarDay = { date: string; saved: CalendarPlan; candidate: CalendarPlan | null };

type Recipe = { id: string; name: string; kcalPerServing: number };
type Slot = keyof typeof mealLabels;
type DraftItem = { recipeId: string; name: string; servings: string };
type Draft = Record<Slot, DraftItem[]>;
type Picker = { slot: Slot; item?: DraftItem; trigger: HTMLButtonElement };
const slots = Object.keys(mealLabels) as Slot[];
const MAX_ITEMS = 4;

function initialDraft(plan?: CalendarPlan): Draft {
  const draft: Draft = { BREAKFAST: [], LUNCH: [], DINNER: [] };
  for (const meal of plan?.day.meals ?? []) {
    draft[meal.slot] = meal.items.map(({ recipeId, recipeName, servings }) => ({
      recipeId, name: recipeName, servings: String(servings),
    }));
  }
  return draft;
}

function servingAmount(value: string) {
  const amount = Number(value.replace(",", "."));
  return /^(?:\d+(?:[.,]\d{1,3})?|[.,]\d{1,3})$/.test(value) && amount >= 0.25 && amount <= 3 ? amount : null;
}

export function ManualMealEditor({ date, label, saved, initial, resolveCandidateId, targetKcal, onCancel, onSaved }: {
  date: string;
  label: string;
  saved: CalendarPlan | null;
  initial?: CalendarPlan;
  resolveCandidateId?: string;
  targetKcal?: number;
  onCancel: () => void;
  onSaved: (day: CalendarDay) => void;
}) {
  const [draft, setDraft] = useState(() => initialDraft(initial));
  const [recipes, setRecipes] = useState<Recipe[]>();
  const [catalogError, setCatalogError] = useState<unknown>();
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [picker, setPicker] = useState<Picker>();
  const [query, setQuery] = useState("");
  const [error, setError] = useState<unknown>();
  const [saving, setSaving] = useState(false);
  const [latest, setLatest] = useState<CalendarPlan | null>();
  const [latestError, setLatestError] = useState<unknown>();
  const [loadingLatest, setLoadingLatest] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const pickButtons = useRef<Partial<Record<Slot, HTMLButtonElement>>>({});
  const servingsInputs = useRef(new Map<string, HTMLInputElement>());
  const focusNext = useRef<string>(null);

  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => {
    if (picker) search.current?.focus();
    else if (focusNext.current) {
      servingsInputs.current.get(focusNext.current)?.focus();
      focusNext.current = null;
    }
  }, [picker]);
  useEffect(() => {
    let active = true;
    void api<Recipe[]>("/recipes").then(items => { if (active) setRecipes(items); })
      .catch(failure => { if (active) setCatalogError(failure); });
    return () => { active = false; };
  }, [catalogAttempt]);

  const byId = new Map(recipes?.map(recipe => [recipe.id, recipe]));
  const items = slots.flatMap(slot => draft[slot]);
  const total = items.reduce((sum, item) => sum + (byId.get(item.recipeId)?.kcalPerServing ?? 0) * (servingAmount(item.servings) ?? 0), 0);
  const invalid = items.some(item => !byId.has(item.recipeId) || servingAmount(item.servings) === null);
  const conflict = error instanceof ApiError && error.code === "MEAL_PLAN_EDIT_CONFLICT";
  const result = picker ? recipes?.filter(recipe => !draft[picker.slot].some(item => item.recipeId === recipe.id) &&
    searchKey(recipe.name).includes(searchKey(query))) : undefined;

  function closePicker() {
    picker?.trigger.focus();
    setPicker(undefined);
  }

  function openPicker(slot: Slot, trigger: HTMLButtonElement, item?: DraftItem) {
    if (picker?.trigger === trigger) {
      closePicker();
      return;
    }
    setQuery("");
    setPicker({ slot, item, trigger });
  }

  function chooseRecipe(recipe: Recipe) {
    if (!picker) return;
    const { slot, item } = picker;
    const replacement = { recipeId: recipe.id, name: recipe.name };
    setDraft(current => ({
      ...current,
      [slot]: item
        ? current[slot].map(row => row.recipeId === item.recipeId ? { ...row, ...replacement } : row)
        : [...current[slot], { ...replacement, servings: "1" }],
    }));
    focusNext.current = `${slot}-${recipe.id}`;
    setPicker(undefined);
  }

  async function reviewLatest() {
    setLoadingLatest(true);
    setLatestError(undefined);
    try {
      const current = await api<CalendarDay[]>(`/meal-plans/calendar?startDate=${date}&dayCount=1`);
      setLatest(current.find(day => day.date === date)?.saved ?? null);
    } catch (failure) {
      setLatestError(failure);
    } finally {
      setLoadingLatest(false);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!items.length || invalid || saving || (conflict && latest === undefined)) return;
    setSaving(true);
    setError(undefined);
    setLatestError(undefined);
    try {
      const result = await api<CalendarDay>(`/meal-plans/calendar/${date}/manual`, "PUT", {
        expectedSavedId: (latest === undefined ? saved : latest)?.id ?? null,
        ...(resolveCandidateId ? { resolveCandidateId } : {}),
        meals: slots.filter(slot => draft[slot].length).map(slot => ({ slot, items: draft[slot].map(item => ({
          recipeId: item.recipeId, servings: servingAmount(item.servings),
        })) })),
      });
      onSaved(result);
    } catch (failure) {
      setLatest(undefined);
      setError(failure);
    } finally {
      setSaving(false);
    }
  }

  return <section className="panel manual-editor" aria-labelledby="manual-heading">
    <header className="calendar-header">
      <div><h2 id="manual-heading" tabIndex={-1} ref={heading}>{saved ? "Chỉnh thực đơn" : "Tự lập thực đơn"}</h2><p className="muted">{label}</p></div>
    </header>
    {catalogError != null && <>
      <Notice error={catalogError} />
      <button type="button" className="secondary" onClick={() => { setCatalogError(undefined); setCatalogAttempt(n => n + 1); }}>Tải lại danh mục món</button>
    </>}
    {!recipes && !catalogError && <p className="muted" role="status">Đang tải danh mục món…</p>}
    <form onSubmit={save}>
      <div className="manual-meals">
        {slots.map(slot => <section key={slot} className="manual-meal" aria-labelledby={`manual-${slot}`}>
          <h3 id={`manual-${slot}`}><Icon name={mealIcons[slot]} /> {mealLabels[slot]}</h3>
          {draft[slot].length ? <ul className="manual-items">
            {draft[slot].map(item => {
              const itemKey = `${slot}-${item.recipeId}`;
              const recipe = byId.get(item.recipeId);
              const amount = servingAmount(item.servings);
              const invalidAmount = amount === null;
              return <li key={item.recipeId}>
                <strong>{item.name}</strong>
                <div className="manual-item-controls">
                  <label htmlFor={itemKey}>Khẩu phần
                    <input id={itemKey} type="text" inputMode="decimal" maxLength={8} value={item.servings}
                      aria-label={`Khẩu phần ${item.name}`} aria-invalid={invalidAmount}
                      aria-describedby={invalidAmount ? `${itemKey}-error` : undefined} disabled={saving}
                      ref={node => { if (node) servingsInputs.current.set(itemKey, node); else servingsInputs.current.delete(itemKey); }}
                      onChange={event => {
                        const servings = event.target.value;
                        setDraft(current => ({ ...current, [slot]: current[slot].map(row => row.recipeId === item.recipeId ? { ...row, servings } : row) }));
                      }} />
                  </label>
                  {recipe && amount !== null && <span>{kcal.format(recipe.kcalPerServing * amount)} kcal</span>}
                  <button type="button" className="secondary" aria-label={`Đổi món ${item.name}`}
                    aria-expanded={picker?.slot === slot && picker.item?.recipeId === item.recipeId}
                    disabled={saving || !recipes}
                    onClick={event => openPicker(slot, event.currentTarget, item)}>Đổi món</button>
                  <button type="button" className="secondary manual-icon-button" aria-label={`Bỏ ${item.name} khỏi ${mealLabels[slot].toLocaleLowerCase("vi")}`}
                    disabled={saving} onClick={() => {
                      if (picker?.slot === slot && picker.item?.recipeId === item.recipeId) setPicker(undefined);
                      setDraft(current => ({ ...current, [slot]: current[slot].filter(row => row.recipeId !== item.recipeId) }));
                      requestAnimationFrame(() => pickButtons.current[slot]?.focus());
                    }}><Icon name="close" /></button>
                </div>
                {invalidAmount && <small id={`${itemKey}-error`} className="field-error">Nhập từ 0,25 đến 3 khẩu phần, tối đa 3 chữ số thập phân.</small>}
                {recipes && !recipe && <small className="field-error">Món này đã ngừng sử dụng. Đổi hoặc bỏ món để lưu thay đổi.</small>}
              </li>;
            })}
          </ul> : <p className="muted">Chưa thêm món.</p>}
          <button type="button" className="secondary manual-add" aria-expanded={picker?.slot === slot && !picker.item}
            aria-label={`Thêm món vào ${mealLabels[slot].toLocaleLowerCase("vi")}`} disabled={saving || !recipes || draft[slot].length >= MAX_ITEMS}
            ref={node => { if (node) pickButtons.current[slot] = node; else delete pickButtons.current[slot]; }}
            onClick={event => openPicker(slot, event.currentTarget)}><Icon name="add" /> Thêm món</button>
          {draft[slot].length === MAX_ITEMS && <small className="muted">Đã đủ 4 món.</small>}
          {picker?.slot === slot && <div className="manual-picker">
            <label htmlFor="manual-recipe-search">{picker.item ? `Chọn món thay cho ${picker.item.name}` : "Tìm món"}</label>
            <input ref={search} id="manual-recipe-search" value={query} onChange={event => setQuery(event.target.value)}
              type="search" disabled={saving} placeholder="Ví dụ: phở bò" onKeyDown={event => {
                if (event.key === "Enter") event.preventDefault();
                if (event.key === "Escape") closePicker();
              }} />
            {result?.length ? <ul>{result.map(recipe => <li key={recipe.id}>
              <button type="button" disabled={saving} onClick={() => chooseRecipe(recipe)}><strong>{recipe.name}</strong>
                <small>{kcal.format(recipe.kcalPerServing)} kcal/khẩu phần</small></button>
            </li>)}</ul> : <p className="muted" role="status">Không tìm thấy món phù hợp.</p>}
          </div>}
        </section>)}
      </div>
      <Notice error={error} />
      <Notice error={latestError} />
      {conflict && latest === undefined && <button type="button" className="secondary" onClick={() => void reviewLatest()}
        disabled={loadingLatest}>{loadingLatest ? "Đang tải…" : "Xem thực đơn mới nhất"}</button>}
      {latest !== undefined && <section className="manual-conflict" aria-labelledby="manual-conflict-title">
        <h3 id="manual-conflict-title">Bản đang lưu</h3>
        <p className="muted">Kiểm tra bản mới nhất trước khi thay bằng các món bạn đang chỉnh.</p>
        {latest ? <MealCards meals={latest.day.meals} compact /> : <p>Ngày này chưa có thực đơn đã lưu.</p>}
      </section>}
      <footer className="manual-summary">
        <div><p>Tổng ước tính <strong>{recipes && !invalid ? `${kcal.format(total)} kcal` : "—"}</strong></p>
          {targetKcal !== undefined && <p className="muted">Mục tiêu {kcal.format(targetKcal)} kcal</p>}
        </div>
        <div className="calendar-action-buttons">
          <button type="button" className="secondary" disabled={saving} onClick={onCancel}>Hủy</button>
          <button type="submit" className="primary" disabled={!recipes || !items.length || invalid || saving || (conflict && latest === undefined)}>
            {saving ? "Đang lưu…" : latest === undefined ? "Lưu thực đơn" : "Lưu bản chỉnh sửa"}
          </button>
        </div>
      </footer>
    </form>
  </section>;
}
