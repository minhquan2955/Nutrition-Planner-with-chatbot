"use client";

import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { Icon, Notice } from "./components";

type Task = { label: string; done: boolean };
type List = { date: string; items: Task[]; streak: number };

export function Checklist() {
  const [list, setList] = useState<List>();
  const [error, setError] = useState<unknown>();
  const [pending, setPending] = useState(false);
  const [adding, setAdding] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    api<List>("/me/checklist").then(data => { if (active) setList(data); })
      .catch(e => { if (active) setError(e); });
    return () => { active = false; };
  }, [attempt]);
  async function save(items: Task[]) {
    if (!list || pending) return;
    setPending(true); setError(undefined);
    setList({ ...list, items });
    try {
      setList(await api<List>("/me/checklist", "PUT", { date: list.date, items }));
      setAdding(false);
    } catch (e) { setList(list); setError(e); }
    finally { setPending(false); }
  }
  const done = list?.items.filter(t => t.done).length;
  return <section className="panel daily-list">
    <div className="panel-heading">
      <h2><Icon name="calendar_today"/>Checklist hôm nay</h2>
      {!!list?.streak && <strong><Icon name="local_fire_department"/>{list.streak} ngày liên tiếp</strong>}
    </div>
    <Notice error={error}/>
    {!list ? error ? <button className="text-button" onClick={() => { setError(undefined); setAttempt(attempt+1); }}>Thử lại</button>
      : <p role="status">Đang tải danh sách…</p> :
      <fieldset disabled={pending}>
        {list.items.map((task,i) => <label key={i}>
          <input type="checkbox" checked={task.done} onChange={() => save(list.items.map((t,j) => j === i ? {...t,done: !t.done} : t))}/>
          {task.label}
        </label>)}
        {adding && <form onSubmit={e => {
          e.preventDefault();
          const label = String(new FormData(e.currentTarget).get("task")).trim();
          if (label) void save([...list.items,{ label, done:false }]);
        }}>
          <input autoFocus name="task" aria-label="Việc cần làm" placeholder="Việc cần làm" required pattern=".*\S.*" maxLength={100}/>
          <button className="primary">Thêm</button>
        </form>}
        <div className="task-actions">
          {list.items.length < 20 && <button className="text-button" onClick={() => setAdding(!adding)}>{adding ? "Hủy" : "＋ Thêm mục"}</button>}
          <b aria-live="polite">{done}/{list.items.length} mục</b>
        </div>
        <p className="muted">{done === list.items.length ? "Đã hoàn thành tất cả việc hôm nay!" : "Hoàn thành tất cả để duy trì chuỗi ngày liên tiếp."}</p>
      </fieldset>}
  </section>;
}
