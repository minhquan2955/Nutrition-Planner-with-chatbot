"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "../lib/api";
import { createUuid } from "../lib/uuid";
import { notifyChecklistSettingsChanged, type ChecklistSettings, type ChecklistState, type ChecklistTemplate } from "./checklist-reminder";
import { BellIcon, Notice } from "./components";

export function ChecklistManager({ settings, pending, save }: {
  settings: ChecklistSettings;
  pending: boolean;
  save: (changes: Partial<ChecklistSettings>) => Promise<void>;
}) {
  const [editing, setEditing] = useState<ChecklistTemplate>();
  const [problem, setProblem] = useState("");

  if (editing) return <form className="checklist-form" onSubmit={event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name")).trim();
    const tasks = String(form.get("tasks")).split("\n").map(label => label.trim()).filter(Boolean);
    if (!name || !tasks.length || tasks.length > 20 || tasks.some(label => label.length > 100)) {
      setProblem("Nhập tên checklist và từ 1 đến 20 việc, mỗi việc tối đa 100 ký tự.");
      return;
    }
    setProblem("");
    const template = { id: editing.id, name, tasks };
    const templates = settings.templates.some(item => item.id === template.id)
      ? settings.templates.map(item => item.id === template.id ? template : item)
      : [...settings.templates, template];
    void save({ templates });
  }}>
    <fieldset disabled={pending}>
      <div className="field">
        <label htmlFor="checklist-name">Tên checklist</label>
        <input id="checklist-name" name="name" required maxLength={80} defaultValue={editing.name} />
      </div>
      <div className="field">
        <label htmlFor="checklist-tasks">Việc cần làm</label>
        <textarea id="checklist-tasks" name="tasks" rows={6} required maxLength={2019} defaultValue={editing.tasks.join("\n")}
          aria-describedby="checklist-tasks-hint" />
        <small id="checklist-tasks-hint">Mỗi dòng là một việc. Sửa danh sách sẽ bắt đầu chuỗi mới cho checklist này.</small>
      </div>
      {problem && <p className="field-error" role="alert">{problem}</p>}
      <div className="checklist-form-actions">
        <button className="secondary" type="button" onClick={() => { setProblem(""); setEditing(undefined); }}>Quay lại</button>
        <button className="primary" type="submit">Lưu checklist</button>
      </div>
    </fieldset>
  </form>;

  return <div className="checklist-library">
    {settings.templates.length === 0 && <p className="muted">Bạn chưa lưu checklist nào.</p>}
    {settings.templates.map(template => {
      const active = template.id === settings.activeId;
      return <div className="checklist-library-row" key={template.id}>
        <div><b>{template.name}</b><small>{template.tasks.length} việc{active ? " · Đang thực hiện" : ""}</small></div>
        <div className="checklist-form-actions">
          {!active && <button className="secondary checklist-select" type="button" disabled={pending}
            aria-label={`Chọn ${template.name}`} onClick={() => void save({ activeId: template.id })}>Chọn</button>}
          <button className="text-button" type="button" disabled={pending} onClick={() => setEditing(template)}
            aria-label={`Sửa ${template.name}`}>Sửa</button>
          <button className="text-button checklist-delete" type="button" disabled={pending} aria-label={`Xóa ${template.name}`}
            onClick={() => {
              if (window.confirm(`Xóa “${template.name}”?`)) {
                void save({ templates: settings.templates.filter(item => item.id !== template.id),
                  activeId: active ? null : settings.activeId });
              }
            }}>Xóa</button>
        </div>
      </div>;
    })}
    <div className="checklist-library-actions">
      <button className="primary" type="button" disabled={pending || settings.templates.length >= 20}
        onClick={() => setEditing({ id: createUuid(), name: "", tasks: [] })}>Tạo checklist</button>
      {settings.activeId && <button className="text-button" type="button" disabled={pending}
        onClick={() => void save({ activeId: null })}>Bỏ chọn checklist</button>}
    </div>
  </div>;
}

export function ChecklistReminderForm({ time, pending, save }: {
  time: string | null;
  pending: boolean;
  save: (time: string | null) => Promise<void>;
}) {
  const [permissionError, setPermissionError] = useState("");
  const [requesting, setRequesting] = useState(false);
  return <form className="checklist-form" onSubmit={async event => {
    event.preventDefault();
    const time = String(new FormData(event.currentTarget).get("time"));
    setPermissionError("");
    if (!window.isSecureContext || !("Notification" in window) || !("serviceWorker" in navigator)) {
      setPermissionError("Trình duyệt cần hỗ trợ thông báo và chạy trên HTTPS hoặc localhost.");
      return;
    }
    setRequesting(true);
    try {
      const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
      if (permission !== "granted") {
        setPermissionError("Hãy cho phép thông báo của NutriPlan trong cài đặt trình duyệt.");
        return;
      }
      await navigator.serviceWorker.register("/checklist-notifications.js");
      await save(time);
    } catch {
      setPermissionError("Chưa bật được thông báo trên trình duyệt này.");
    } finally {
      setRequesting(false);
    }
  }}>
    <fieldset disabled={pending || requesting}>
      <div className="field">
        <label htmlFor="checklist-reminder-time">Giờ nhắc hằng ngày (giờ Việt Nam)</label>
        <input id="checklist-reminder-time" name="time" type="time" defaultValue={time ?? "20:00"} required />
        <small>Mặc định lúc 20:00. Cho phép thông báo và giữ một tab NutriPlan đang đăng nhập để nhận nhắc khi checklist còn việc chưa hoàn thành.</small>
      </div>
      {permissionError && <p className="field-error" role="alert">{permissionError}</p>}
      <div className="checklist-form-actions">
        {time && <button className="secondary" type="button" onClick={() => void save(null)}>Tắt nhắc</button>}
        <button className="primary" type="submit">Lưu giờ nhắc</button>
      </div>
    </fieldset>
  </form>;
}

export function ChecklistReminderSettings() {
  const [settings, setSettings] = useState<ChecklistSettings>();
  const [error, setError] = useState<unknown>();
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    api<ChecklistState>("/me/checklist").then(data => { if (active) setSettings(data.settings); })
      .catch(e => { if (active) setError(e); });
    return () => { active = false; };
  }, [attempt]);

  async function save(reminderTime: string | null) {
    if (!settings) return;
    setPending(true);
    setError(undefined);
    setStatus("");
    try {
      const result = await api<ChecklistState>("/me/checklist/settings", "PUT", { ...settings, reminderTime });
      setSettings(result.settings);
      setStatus(reminderTime ? `Đã đặt giờ nhắc ${reminderTime}.` : "Đã tắt nhắc checklist.");
      notifyChecklistSettingsChanged();
    } catch (e) {
      setError(e);
      if (e instanceof ApiError && e.code === "CHECKLIST_CONFLICT") {
        setSettings(undefined);
        setAttempt(value => value + 1);
      }
    } finally {
      setPending(false);
    }
  }

  return <section className="panel" aria-labelledby="checklist-reminder-settings">
    <div className="section-title"><span className="icon-well"><BellIcon /></span><div>
      <h2 id="checklist-reminder-settings">Nhắc checklist</h2>
      {settings && <p>{settings.reminderTime ? `Đang đặt nhắc lúc ${settings.reminderTime}` : "Đã tắt nhắc"}</p>}
    </div></div>
    <Notice error={error} />
    {settings ? <ChecklistReminderForm key={settings.reminderTime ?? "off"} time={settings.reminderTime} pending={pending} save={save} />
      : error ? <button className="text-button" type="button" onClick={() => { setError(undefined); setAttempt(value => value + 1); }}>Tải lại giờ nhắc</button>
      : <p role="status">Đang tải cài đặt nhắc…</p>}
    {status && <p className="checklist-status" role="status">{status}</p>}
  </section>;
}
