"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { api, ApiError } from "../lib/api";
import { ChecklistManager, ChecklistReminderForm } from "./checklist-settings";
import { notifyChecklistSettingsChanged, type ChecklistSettings, type ChecklistState } from "./checklist-reminder";
import { BellIcon, Icon, Notice } from "./components";

export function Checklist() {
  const [list, setList] = useState<ChecklistState>();
  const [error, setError] = useState<unknown>();
  const [pending, setPending] = useState(false);
  const [panel, setPanel] = useState<"manage" | "reminder">();
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (window.location.hash === "#checklist") document.getElementById("checklist")?.scrollIntoView();
  }, []);
  useEffect(() => {
    let active = true;
    api<ChecklistState>("/me/checklist").then(data => { if (active) setList(data); })
      .catch(e => { if (active) setError(e); });
    return () => { active = false; };
  }, [attempt]);

  async function save(path: string, body: unknown, optimisticItems?: ChecklistState["items"]) {
    if (!list || pending) return;
    setPending(true);
    setError(undefined);
    setStatus("");
    if (optimisticItems) setList({ ...list, items: optimisticItems });
    try {
      const next = await api<ChecklistState>(path, "PUT", body);
      setList(next);
      if (path.endsWith("/settings")) {
        setPanel(undefined);
        notifyChecklistSettingsChanged();
        const reset = next.settings.activeId === list.settings.activeId && next.revision !== list.revision;
        setStatus(reset ? "Đã bắt đầu chuỗi mới." : "Đã lưu thay đổi.");
      }
    } catch (e) {
      setError(e);
      if (e instanceof ApiError && e.code === "CHECKLIST_CONFLICT") {
        setPanel(undefined);
        setList(undefined);
        setAttempt(value => value + 1);
      } else if (optimisticItems) {
        setList(list);
      }
    } finally {
      setPending(false);
    }
  }

  const done = list?.items.filter(task => task.done).length ?? 0;
  const settings = list?.settings;
  const activeName = settings?.templates.find(template => template.id === settings.activeId)?.name;
  const updateSettings = (changes: Partial<ChecklistSettings>) => save("/me/checklist/settings", { ...settings, ...changes });

  return <section className="panel daily-list" id="checklist" aria-labelledby="checklist-heading">
    <div className="panel-heading">
      <h2 id="checklist-heading"><Icon name="calendar_today" />Checklist hôm nay</h2>
      {settings && <button className="checklist-bell" type="button"
        aria-label="Giờ nhắc checklist" title={settings.reminderTime ? `Nhắc lúc ${settings.reminderTime}` : "Đặt giờ nhắc checklist"}
        data-enabled={!!settings.reminderTime} onClick={() => { setError(undefined); setPanel("reminder"); }} disabled={pending}>
        <BellIcon />
      </button>}
    </div>
    {!panel && <Notice error={error} />}
    {!list ? error
      ? <button className="text-button" onClick={() => { setError(undefined); setAttempt(value => value + 1); }}>Tải lại checklist</button>
      : <p role="status">Đang tải checklist…</p>
      : <fieldset disabled={pending}>
        {settings && <div className="checklist-controls">
          <div className="checklist-choice">
            <span>Checklist đang thực hiện</span>
            <h3>{activeName ?? "Chưa chọn checklist"}</h3>
          </div>
          <button className="text-button" type="button" onClick={() => { setError(undefined); setPanel("manage"); }}>
            Quản lý checklist
          </button>
        </div>}
        {list.items.map((task, index) => <label className="checklist-item" key={`${list.revision}-${index}`}>
          <input type="checkbox" checked={task.done} onChange={event => {
            const checked = event.currentTarget.checked;
            void save("/me/checklist", { date: list.date, revision: list.revision, index, done: checked },
              list.items.map((item, position) => position === index ? { ...item, done: checked } : item));
          }} />
          {task.label}
        </label>)}
        {list.items.length > 0 ? <>
          <div className="task-actions">
            <span className="checklist-streak"><Icon name="local_fire_department" />{list.streak} ngày liên tiếp</span>
            <b aria-live="polite">{done}/{list.items.length} mục</b>
          </div>
          {done === list.items.length ? !pending && <div className="checklist-complete" role="status">
            <span className="checklist-complete-mark" aria-hidden="true">✓</span>
            <p><strong>Chúc mừng!</strong> Bạn đã hoàn thành checklist hôm nay.</p>
          </div> : <p className="muted">Hoàn thành mọi mục để duy trì chuỗi.</p>}
        </> : <p className="muted">Chọn danh sách trong mục Quản lý checklist để bắt đầu.</p>}
      </fieldset>}
    {status && <p className="checklist-status" role="status">{status}</p>}
    {panel && settings && <ChecklistDialog
      title={panel === "manage" ? "Quản lý checklist" : "Giờ nhắc checklist"}
      pending={pending} close={() => { setPanel(undefined); setError(undefined); }}>
      <Notice error={error} />
      {panel === "manage"
        ? <ChecklistManager settings={settings} pending={pending} save={updateSettings} />
        : <ChecklistReminderForm time={settings.reminderTime} pending={pending} save={reminderTime => updateSettings({ reminderTime })} />}
    </ChecklistDialog>}
  </section>;
}

function ChecklistDialog({ title, pending, close, children }: {
  title: string; pending: boolean; close: () => void; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="checklist-dialog" aria-labelledby="checklist-dialog-title"
    onCancel={event => { event.preventDefault(); if (!pending) close(); }}>
    <div className="checklist-dialog-heading">
      <h2 id="checklist-dialog-title">{title}</h2>
      <button type="button" className="checklist-bell" aria-label="Đóng" onClick={close} disabled={pending}><Icon name="close" /></button>
    </div>
    {children}
  </dialog>;
}
