"use client";

import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { searchKey } from "../lib/vietnamese-search";
import { Icon, Notice } from "./components";

const amount = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 });

type Food = {
  id: string;
  name: string;
  preparationState: string | null;
  kcalPer100g: number | null;
  proteinPer100g: number | null;
  fatPer100g: number | null;
  carbohydratePer100g: number | null;
  imageUrl: string | null;
};

const nutrients = [
  { key: "kcalPer100g", label: "Năng lượng", unit: "kcal" },
  { key: "proteinPer100g", label: "Chất đạm (protein)", unit: "g" },
  { key: "fatPer100g", label: "Chất béo", unit: "g" },
  { key: "carbohydratePer100g", label: "Carbohydrate", unit: "g" },
] as const;

function FoodThumb({ src, onError }: { src: string | null; onError: () => void }) {
  if (!src) {
    return <span className="icon-well"><Icon name="eco" /></span>;
  }
  return (
    <span className="catalog-thumb">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" loading="lazy" onError={onError} />
    </span>
  );
}

export function Catalog({ initialQuery = "" }: { initialQuery?: string }) {
  const [foods, setFoods] = useState<Food[]>();
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState(initialQuery);
  const [selectedId, setSelectedId] = useState("");
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const search = searchKey(query);
  const matches = foods?.filter(food => searchKey(food.name).includes(search)) ?? [];
  const selected = matches.find(food => food.id === selectedId) ?? matches[0];

  useEffect(() => {
    let active = true;
    void api<Food[]>("/food-lookup")
      .then(result => { if (active) setFoods(result); })
      .catch(failure => { if (active) setError(failure); });
    return () => { active = false; };
  }, [attempt]);

  function markBroken(url: string | null) {
    if (!url) return;
    setBrokenImages(prev => (prev[url] ? prev : { ...prev, [url]: true }));
  }

  function resolveImage(food: Food): string | null {
    const customUrl = `/foods/items/${encodeURIComponent(food.id)}.png`;
    if (!brokenImages[customUrl]) return customUrl;
    if (food.imageUrl && !brokenImages[food.imageUrl]) return food.imageUrl;
    return null;
  }

  return <>
    <section className="panel catalog-tools" aria-label="Tìm kiếm thực phẩm">
      <div className="catalog-search"><Icon name="search" />
        <input type="search" aria-label="Tìm thực phẩm" placeholder="Tìm theo tên thực phẩm…" value={query}
          onChange={event => { setQuery(event.target.value); setSelectedId(""); }} />
      </div>
    </section>
    <div className="catalog-layout">
      <section aria-label="Kết quả tra cứu">
        <Notice error={error} />
        {error != null && <button className="secondary" onClick={() => {
          setError(null);
          setAttempt(previous => previous + 1);
        }}>Tải lại danh mục</button>}
        {!foods && !error && <p role="status">Đang tải danh mục…</p>}
        {foods && !matches.length && <p className="muted" role="status">
          {foods.length ? "Không tìm thấy thực phẩm phù hợp." : "Danh mục chưa có dữ liệu."}
        </p>}
        {matches.length > 0 && <ul className="catalog-results">
          {matches.map(food => {
            const imgSrc = resolveImage(food);
            return <li key={food.id}>
              <button type="button" className="catalog-result" aria-pressed={selected?.id === food.id}
                onClick={() => setSelectedId(food.id)}>
                <FoodThumb
                  src={imgSrc}
                  onError={() => markBroken(imgSrc)}
                />
                <span className="catalog-card-copy"><strong>{food.name}</strong>
                  {food.preparationState && <small>{food.preparationState}</small>}
                </span>
              </button>
            </li>;
          })}
        </ul>}
      </section>
      {selected && <section className="panel catalog-detail" aria-label="Chi tiết thực phẩm">
        {(() => {
          const detailSrc = resolveImage(selected);
          return detailSrc ? (
            <div className="catalog-detail-image">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={detailSrc}
                alt={selected.name}
                onError={() => markBroken(detailSrc)}
              />
            </div>
          ) : null;
        })()}
        <div className="catalog-detail-hero">
          <h2>{selected.name}</h2>
          {selected.preparationState && <p>{selected.preparationState}</p>}
        </div>
        <p className="muted">Trong 100 g phần ăn được</p>
        <dl className="catalog-nutrition">
          {nutrients.map(({ key, label, unit }) => <div key={key}>
            <dt>{label}</dt>
            <dd>{selected[key] === null ? "Chưa có dữ liệu" : `${amount.format(selected[key])} ${unit}`}</dd>
          </div>)}
        </dl>
      </section>}
    </div>
  </>;
}
