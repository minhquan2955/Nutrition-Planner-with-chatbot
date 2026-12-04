"use client";

import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { FoodPlaceholder, Icon, Notice } from "./components";
import { type Recipe } from "./meal-plan";

const amount = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 });

function searchKey(text: string) {
  return text.toLocaleLowerCase("vi").normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").trim();
}

type Food = { id: string; name: string; preparationState: string; kcalPer100g: number; source: string };

export function Catalog({ openChat }: { openChat: (draft: string) => void }) {
  const [recipes, setRecipes] = useState<Recipe[]>();
  const [foods, setFoods] = useState<Food[]>();
  const [foodError, setFoodError] = useState<unknown>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [tab, setTab] = useState<"recipes" | "foods">("recipes");
  const [portion, setPortion] = useState(1);
  const search = searchKey(query);
  const items = tab === "recipes" ? recipes : foods;
  const matches = items?.filter(item => searchKey(item.name).includes(search)) ?? [];
  const selected = matches.find(item => item.id === selectedId) ?? matches[0];
  const loadError = tab === "recipes" ? error : foodError;

  useEffect(() => {
    let active = true;
    void api<Recipe[]>("/recipes").then(result => {
      if (active) setRecipes(result);
    }).catch(failure => {
      if (active) setError(failure);
    });
    void api<Food[]>("/foods").then(result => {
      if (active) setFoods(result);
    }).catch(failure => {
      if (active) setFoodError(failure);
    });
    return () => { active = false; };
  }, [attempt]);

  return <>
    <header className="page-heading"><div><h1>Tra cứu dinh dưỡng</h1>
      <p className="muted">Tìm món ăn và xem năng lượng, khẩu phần cùng nguồn dữ liệu.</p>
    </div></header>
    <section className="panel catalog-tools" aria-label="Bộ lọc tra cứu">
      <div className="catalog-tools-row">
        <div className="catalog-search"><Icon name="search" />
          <input type="search" aria-label="Tìm món ăn" placeholder="Tìm món ăn…" value={query}
            onChange={event => { setQuery(event.target.value); setSelectedId(""); setPortion(1); }} />
        </div>
        <button className="primary" onClick={() => openChat(query.trim() ? `Cho tôi biết dinh dưỡng của ${query.trim()}` : "")}>
          <Icon name="auto_awesome" /> Hỏi AI về món ăn
        </button>
      </div>
      <div className="catalog-filters" aria-label="Loại thực phẩm">
        <button className="secondary" aria-pressed={tab === "recipes"} onClick={() => { setTab("recipes"); setSelectedId(""); setPortion(1); }}>Món ăn</button>
        <button className="secondary" aria-pressed={tab === "foods"} onClick={() => { setTab("foods"); setSelectedId(""); setPortion(1); }}>Nguyên liệu</button>
      </div>
    </section>
    <div className="catalog-layout">
      <section className="catalog-list" aria-label="Kết quả tra cứu">
        <Notice error={loadError} />
        {loadError != null && <button className="secondary" onClick={() => {
          setError(null);
          setFoodError(null);
          setAttempt(previous => previous + 1);
        }}>Tải lại danh mục</button>}
        {!items && !loadError && <p role="status">Đang tải danh mục…</p>}
        {items && !matches.length && <p className="muted">
          {search ? "Không tìm thấy món phù hợp." : "Danh mục chưa có dữ liệu."}
        </p>}
        <ul className="catalog-results">
          {matches.map(item => <li key={item.id}>
            <button type="button" className="catalog-result" aria-pressed={selected?.id === item.id}
              onClick={() => { setSelectedId(item.id); setPortion(1); }}>
              <FoodPlaceholder />
              <span className="catalog-card-copy"><strong>{item.name}</strong><small>{"kcalPerServing" in item
                ? `${amount.format(item.kcalPerServing)} kcal/khẩu phần` : `${amount.format(item.kcalPer100g)} kcal/100 g`}</small></span>
            </button>
          </li>)}
        </ul>
      </section>
      <section className="panel catalog-detail" aria-label="Chi tiết món ăn">
        {selected ? <>
          <div className="panel-heading"><h3>Chi tiết dinh dưỡng</h3></div>
          <div className="catalog-detail-hero"><FoodPlaceholder />
            <div><h2>{selected.name}</h2><span>{"kcalPerServing" in selected ? "Đơn vị theo khẩu phần" : selected.preparationState}</span></div>
          </div>
          <div className="catalog-portions" role="group" aria-label="Khẩu phần">
            {[0.5, 1, 1.5].map(value => <button key={value} className="secondary" aria-pressed={portion === value}
              onClick={() => setPortion(value)}>{"kcalPerServing" in selected ? `${amount.format(value)} khẩu phần` : `${value * 100} g`}</button>)}
          </div>
          <dl className="catalog-nutrition">
            <div><dt>Năng lượng</dt><dd>{amount.format(portion * ("kcalPerServing" in selected ? selected.kcalPerServing : selected.kcalPer100g))} kcal</dd></div>
            {["Protein (Đạm)", "Carb (Tinh bột)", "Chất béo", "Chất xơ"].map(label => <div key={label}><dt>{label}</dt><dd>—</dd></div>)}
          </dl>
          <p className="muted">Chưa có dữ liệu cho các mục hiển thị dấu gạch ngang.</p>
          {"instructions" in selected && selected.instructions && <p>{selected.instructions}</p>}
          {"ingredients" in selected && selected.ingredients.length > 0 && <>
            <h3>Nguyên liệu theo khẩu phần</h3>
            <ul className="catalog-ingredients">{selected.ingredients.map(ingredient => <li key={ingredient.name}>
              <div><strong>{ingredient.name}</strong><small>{ingredient.preparationState} · {ingredient.source}</small></div>
              <span>{amount.format(portion * ingredient.gramsPerServing)} g<br />{amount.format(ingredient.kcalPer100g)} kcal/100 g</span>
            </li>)}</ul>
          </>}
          {selected.source && <p className="helper-note">Nguồn dữ liệu · {selected.source}</p>}
          <button className="secondary" onClick={() => openChat(`Gợi ý cách chế biến ${selected.name}`)}><Icon name="auto_awesome" /> Hỏi AI gợi ý chế biến</button>
        </> : <p className="muted">Chọn một món để xem thành phần.</p>}
      </section>
    </div>
  </>;
}
