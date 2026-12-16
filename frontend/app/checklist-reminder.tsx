"use client";

import { useEffect } from "react";
import { api } from "../lib/api";

export type ChecklistTemplate = { id: string; name: string; tasks: string[] };
export type ChecklistSettings = {
  version: number;
  templates: ChecklistTemplate[];
  activeId: string | null;
  reminderTime: string | null;
};
export type ChecklistState = {
  date: string;
  items: { label: string; done: boolean }[];
  streak: number;
  revision: number;
  settings: ChecklistSettings;
};

const settingsEvent = "nutriplan-checklist-settings";
const oneDay = 24 * 60 * 60 * 1000;

export function notifyChecklistSettingsChanged() {
  window.dispatchEvent(new Event(settingsEvent));
  try { localStorage.setItem(settingsEvent, String(Date.now())); } catch { /* Still refresh this tab. */ }
}

export function ChecklistNotifications({ accountId }: { accountId: string }) {
  useEffect(() => {
    if (!("Notification" in window) || !("serviceWorker" in navigator)) return;
    const sentKey = `nutriplan-checklist-notified:${accountId}`;
    let sent = "";
    let timer: number | undefined;
    let active = true;
    let request = 0;

    async function refresh() {
      window.clearTimeout(timer);
      const current = ++request;
      if (Notification.permission !== "granted") return;
      try {
        const checklist = await api<ChecklistState>("/me/checklist");
        const time = checklist.settings?.reminderTime;
        if (!active || current !== request || !time) return;

        const due = Date.parse(`${checklist.date}T${time}:00+07:00`);
        if (Date.now() >= due && checklist.items.some(task => !task.done)) {
          const show = async () => {
            if (!active || current !== request) return;
            try { if (localStorage.getItem(sentKey) === checklist.date) return; } catch { /* Use this tab's state. */ }
            if (sent === checklist.date) return;
            await navigator.serviceWorker.register("/checklist-notifications.js");
            const registration = await navigator.serviceWorker.ready;
            if (!active || current !== request) return;
            await registration.showNotification("Hoàn thành checklist hôm nay", {
              body: "Bạn còn việc chưa đánh dấu. Mở NutriPlan để xem checklist.",
              icon: "/image.png",
              tag: `${sentKey}:${checklist.date}`,
            });
            sent = checklist.date;
            try { localStorage.setItem(sentKey, sent); } catch { /* Use this tab's state. */ }
          };
          if (navigator.locks) {
            await navigator.locks.request(sentKey, { ifAvailable: true }, lock => lock && show());
          } else {
            await show();
          }
        }
        if (!active || current !== request) return;
        const next = Date.now() < due ? due : due + oneDay;
        timer = window.setTimeout(refresh, Math.max(1000, next - Date.now()));
      } catch {
        if (active && current === request) timer = window.setTimeout(refresh, 60_000);
      }
    }

    function onStorage(event: StorageEvent) {
      if (event.key === settingsEvent) void refresh();
    }
    function onVisibility() {
      if (!document.hidden) void refresh();
    }
    void refresh();
    window.addEventListener(settingsEvent, refresh);
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener(settingsEvent, refresh);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [accountId]);
  return null;
}
