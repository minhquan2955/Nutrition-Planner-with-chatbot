"use client";

import { FoodPlaceholder, Icon } from "./components";

export type ChatMealDecision = "PENDING" | "ACCEPTED" | "REJECTED";

export type Job = {
  jobId: string;
  status: "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "TIMED_OUT";
  mealPlanId: string | null;
  errorCode: string | null;
  startDate: string;
  dayCount: 1 | 7;
  chatDecision?: ChatMealDecision | null;
};

export const mealLabels = { BREAKFAST: "Bữa sáng", LUNCH: "Bữa trưa", DINNER: "Bữa tối" };
export const mealIcons = { BREAKFAST: "light_mode", LUNCH: "restaurant", DINNER: "dark_mode" };
export type PlanDay = {
  date: string;
  targetKcal: number | null;
  totalKcal: number;
  meals: {
    slot: keyof typeof mealLabels;
    items: { recipeId: string; recipeName: string; servings: number; kcal: number }[];
  }[];
};
export type Plan = Omit<PlanDay, "totalKcal"> & { id: string; explanation: string; totalKcal: number | null; days?: PlanDay[] };

export const kcal = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
const quantity = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 });

export function isPending(job: Job | undefined) {
  return job?.status === "QUEUED" || job?.status === "RUNNING";
}

export function MealCards({ meals, compact = false, showEmpty = false }: { meals: PlanDay["meals"]; compact?: boolean; showEmpty?: boolean }) {
  const displayed = showEmpty ? (Object.keys(mealLabels) as (keyof typeof mealLabels)[])
    .map(slot => meals.find(meal => meal.slot === slot) ?? { slot, items: [] }) : meals;
  return <div className={compact ? "calendar-meals" : "meal-detail-grid"}>{displayed.map(meal => <section className="meal-group" key={meal.slot}>
    {compact ? <span className="calendar-meal-icon"><Icon name={mealIcons[meal.slot]} /></span> : <FoodPlaceholder icon={mealIcons[meal.slot]} />}
    <div className="meal-card-copy">
      <h3>{mealLabels[meal.slot]}</h3>
      {meal.items.length ? <ul>{meal.items.map(item => <li className="meal-item" key={item.recipeId}>
        <div><strong>{item.recipeName}</strong><small>{quantity.format(item.servings)} khẩu phần</small></div>
        <span>{kcal.format(item.kcal)} kcal</span>
      </li>)}</ul> : <p className="muted">Chưa có món.</p>}
    </div>
  </section>)}</div>;
}

export function planDays(plan: Plan): PlanDay[] {
  if (plan.days?.length) return plan.days;
  return plan.totalKcal === null ? [] : [{ ...plan, totalKcal: plan.totalKcal }];
}

export function PlanDays({ plan }: { plan: Plan }) {
  const days = planDays(plan);
  return <div className={days.length > 1 ? "weekly-plan" : undefined}>
    {days.map(day => {
      const label = <><time dateTime={day.date}>{day.date.split("-").reverse().join("/")}</time>
        {` · ${kcal.format(day.totalKcal)} kcal ước tính`}
        {day.targetKcal !== null && ` · Mục tiêu ${kcal.format(day.targetKcal)} kcal`}</>;
      return days.length > 1 ? <details key={day.date}>
        <summary>{label}</summary><MealCards meals={day.meals} />
      </details> : <div key={day.date}><p>{label}</p><MealCards meals={day.meals} /></div>;
    })}
  </div>;
}
