"use client";

import { useEffect, useState } from "react";
import { api, type ProfileView } from "../lib/api";
import { FoodPlaceholder, Icon, Notice } from "./components";
import { mealIcons, mealLabels, planDays, type Plan, type Recipe } from "./meal-plan";

const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

export function Dashboard({ view, edit, openMeals, openChat, openCatalog, openMetrics }: {
  view: ProfileView | null;
  edit: () => void;
  openMeals: () => void;
  openChat: (draft: string) => void;
  openCatalog: () => void;
  openMetrics: () => void;
}) {
  const [plan, setPlan] = useState<Plan>();
  const [recipe, setRecipe] = useState<Recipe>();
  const [planError, setPlanError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [question, setQuestion] = useState("");
  const metrics = view?.metrics;
  const days = plan ? planDays(plan) : [];
  const day = days[0];

  useEffect(() => {
    let active = true;
    void api<Plan | undefined>("/meal-plans/latest")
      .then(result => { if (active) setPlan(result); })
      .catch(error => { if (active) setPlanError(error); })
      .finally(() => { if (active) setLoading(false); });
    void api<Recipe[]>("/recipes")
      .then(results => { if (active) setRecipe(results[0]); })
      .catch(() => { /* The full catalog remains available from the dashboard. */ });
    return () => { active = false; };
  }, []);

  return <div className="overview">
    <section className="panel overview-ai">
      <div className="overview-ai-heading">
        <div className="assistant-portrait" aria-hidden="true" />
        <div><h2>NutriPlan AI <Icon name="auto_awesome" /></h2>
          <p>Tra cứu dinh dưỡng và tạo thực đơn cá nhân hóa theo mục tiêu của bạn.</p></div>
      </div>
      <form className="overview-question" onSubmit={event => { event.preventDefault(); openChat(question.trim()); }}>
        <Icon name="chat_bubble" />
        <input aria-label="Hỏi NutriPlan AI" placeholder="Hỏi NutriPlan AI để tra cứu dinh dưỡng..."
          value={question} onChange={event => setQuestion(event.target.value)} />
        <button type="submit" className="text-button">Mở Chatbot <span aria-hidden="true">→</span></button>
      </form>
      <div className="overview-actions">
        <button className="primary" onClick={metrics ? openMeals : edit}><Icon name="auto_awesome" /> Tạo thực đơn với AI</button>
        <button className="secondary" onClick={() => openChat("Gợi ý bữa sáng giàu protein")}><Icon name="fitness_center" /> Gợi ý bữa sáng giàu protein</button>
        <button className="secondary" onClick={() => openChat("Tra cứu dinh dưỡng của yến mạch")}><Icon name="eco" /> Tra cứu dinh dưỡng của yến mạch</button>
      </div>
    </section>
    <section className="panel overview-meals">
      <div className="panel-heading">
        <h2><Icon name="calendar_today" /> {days.length > 1 ? "Thực đơn bảy ngày" : "Thực đơn một ngày"}</h2>
        <button className="text-button" onClick={openMeals}>Xem thực đơn chi tiết →</button>
      </div>
      {loading && <p role="status">Đang tải gợi ý đã lưu…</p>}
      <Notice error={planError} />
      {day && <>
        {days.length > 1 && <p className="muted">Ngày đầu · <time dateTime={day.date}>{day.date.split("-").reverse().join("/")}</time></p>}
        <dl className="meal-totals">
          <div><dt>Kcal mục tiêu</dt><dd>{number.format(day.targetKcal)} kcal</dd></div>
          <div><dt>Tổng ước tính</dt><dd>{number.format(day.totalKcal)} kcal</dd></div>
        </dl>
        <div className="overview-meal-grid">
          {day.meals.map(meal => <section key={meal.slot} className="overview-meal">
            <div className="meal-card-media"><FoodPlaceholder icon={mealIcons[meal.slot]} />
              <span className="calorie-badge">{number.format(meal.items.reduce((total, item) => total + item.kcal, 0))} kcal</span>
            </div>
            <h3>{mealLabels[meal.slot]}</h3>
            <ul>{meal.items.map(item => <li key={item.recipeId}>
              <strong>{item.recipeName}</strong>
              <span>{number.format(item.servings)} khẩu phần · {number.format(item.kcal)} kcal</span>
            </li>)}</ul>
          </section>)}
        </div>
      </>}
      {!loading && !plan && !planError && <p className="muted">
        {metrics ? "Bạn chưa có gợi ý đã lưu." : "Hãy lưu hồ sơ có chỉ số ước tính để nhận gợi ý."}
      </p>}
      {!loading && !plan && !planError && <div className="overview-meal-grid meal-empty-grid">
        {(Object.keys(mealLabels) as (keyof typeof mealLabels)[]).map(slot => <section key={slot} className="overview-meal">
          <FoodPlaceholder icon={mealIcons[slot]} /><h3>{mealLabels[slot]}</h3>
        </section>)}
      </div>}
      <p className="muted">Gợi ý mang tính tham khảo và không kiểm tra dị ứng, thực phẩm loại trừ hoặc ngân sách.</p>
    </section>
    <div className="overview-bottom">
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
      <section className="panel">
        <div className="panel-heading">
          <h2><Icon name="search" /> Tra cứu nhanh</h2>
          <button className="text-button" onClick={openCatalog}>Tra cứu chi tiết →</button>
        </div>
        {recipe && <div className="overview-recipe">
          <FoodPlaceholder />
          <div><strong>{recipe.name}</strong><p>Dinh dưỡng theo khẩu phần</p>
            <span className="recipe-kcal">{number.format(recipe.kcalPerServing)} kcal</span>
          </div>
        </div>}
      </section>
    </div>
  </div>;
}
