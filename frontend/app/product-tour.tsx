"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

export type TourStep = {
  id: string;
  selector: string;
  mobileSelector?: string;
  title: string;
  body: string;
};

const ALL_STEPS: readonly TourStep[] = [
  {
    id: "sidebar",
    selector: "#main-navigation",
    mobileSelector: "#menu-toggle",
    title: "Menu điều hướng chính",
    body: "Toàn bộ 8 khu vực của NutriPlan nằm ở đây: Tổng quan, Nhật ký ăn, Đi chợ, Báo cáo, Tra cứu, Greenie, Thực đơn và Chỉ số.",
  },
  {
    id: "intake",
    selector: ".overview-intake",
    title: "Thực nạp trong ngày",
    body: "Chọn ngày trên biểu đồ để xem lượng ăn đã ghi và thực đơn dự kiến. Dùng mũi tên để đổi tuần hoặc chọn Hôm nay để quay lại.",
  },
  {
    id: "meals",
    selector: ".overview-meals",
    title: "Thực đơn dự kiến 7 ngày",
    body: "Xem nhanh các bữa ăn theo từng ngày trong tuần. Bấm vào bữa ăn hoặc Mở lịch để tạo thực đơn AI, chỉnh sửa thủ công và gom danh sách đi chợ.",
  },
  {
    id: "tracker",
    selector: ".tracker",
    title: "Theo dõi sức khỏe hằng ngày",
    body: "Ghi nhanh cân nặng và lượng nước uống mỗi ngày (có nút cộng nhanh +250 ml / +500 ml) để bám sát lộ trình cân nặng mục tiêu.",
  },
  {
    id: "checklist",
    selector: ".daily-list",
    title: "Checklist thói quen hôm nay",
    body: "Tích hoàn thành các thói quen tốt mỗi ngày để giữ chuỗi liên tiếp. Bạn có thể tự tạo hoặc chỉnh sửa danh sách riêng trong Quản lý checklist.",
  },
  {
    id: "ai",
    selector: ".create-meal",
    title: "Tạo thực đơn AI & Hỏi Greenie",
    body: "Bấm nút này để tạo thực đơn cá nhân hóa theo mục tiêu, hoặc nhập câu hỏi vào ô Hỏi Greenie trên trang Tổng quan. Cần xem lại? Bấm nút Hướng dẫn ở góc trên bất cứ lúc nào!",
  },
];

type Rect = { top: number; left: number; width: number; height: number };

function findTarget(step: TourStep): HTMLElement | null {
  if (typeof window === "undefined") return null;
  const preferMobile = window.innerWidth <= 940 && step.mobileSelector;
  const el = (preferMobile ? document.querySelector<HTMLElement>(step.mobileSelector!) : null)
    ?? document.querySelector<HTMLElement>(step.selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? el : null;
}

export function ProductTour({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [viewport, setViewport] = useState({ w: 1280, h: 800 });

  const steps = useMemo(() => {
    if (!open || typeof window === "undefined") return ALL_STEPS;
    const available = ALL_STEPS.filter(step => findTarget(step) !== null);
    return available.length > 0 ? available : ALL_STEPS;
  }, [open]);

  const safeIndex = Math.min(index, steps.length - 1);
  const current = steps[safeIndex];

  const measure = useCallback(() => {
    if (!open || !current) return;
    setViewport({ w: window.innerWidth, h: window.innerHeight });
    const el = findTarget(current);
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    const pad = 8;
    setRect({
      top: Math.max(4, r.top - pad),
      left: Math.max(4, r.left - pad),
      width: Math.min(window.innerWidth - 8, r.width + pad * 2),
      height: Math.min(window.innerHeight - 8, r.height + pad * 2),
    });
  }, [open, current]);

  useEffect(() => {
    if (!open || !current) return;
    const el = findTarget(current);
    if (el) {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center", inline: "nearest" });
    }
    const t1 = setTimeout(measure, 60);
    const t2 = setTimeout(measure, 360);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, current, measure]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        if (safeIndex + 1 < steps.length) setIndex(safeIndex + 1);
        else onClose();
      } else if (event.key === "ArrowLeft" && safeIndex > 0) {
        event.preventDefault();
        setIndex(safeIndex - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, safeIndex, steps.length, onClose]);

  if (!open || !current) return null;

  // Compute smart popover placement without overflowing viewport
  const cardWidth = Math.min(340, viewport.w - 24);
  const estHeight = 205;
  const gap = 14;
  let placement: "bottom" | "top" | "right" | "left" | "center" = "center";
  let cardTop = Math.max(16, (viewport.h - estHeight) / 2);
  let cardLeft = Math.max(12, (viewport.w - cardWidth) / 2);

  if (rect) {
    const spaceRight = viewport.w - (rect.left + rect.width);
    const spaceLeft = rect.left;
    const spaceBottom = viewport.h - (rect.top + rect.height);
    const spaceTop = rect.top;

    if (current.id === "sidebar" && spaceRight >= cardWidth + gap + 12) {
      placement = "right";
      cardLeft = rect.left + rect.width + gap;
      cardTop = Math.min(Math.max(16, rect.top + 36), viewport.h - estHeight - 16);
    } else if (spaceBottom >= estHeight + gap + 12) {
      placement = "bottom";
      cardTop = rect.top + rect.height + gap;
      cardLeft = Math.min(Math.max(12, rect.left + rect.width / 2 - cardWidth / 2), viewport.w - cardWidth - 12);
    } else if (spaceTop >= estHeight + gap + 12) {
      placement = "top";
      cardTop = Math.max(12, rect.top - estHeight - gap);
      cardLeft = Math.min(Math.max(12, rect.left + rect.width / 2 - cardWidth / 2), viewport.w - cardWidth - 12);
    } else if (spaceLeft >= cardWidth + gap + 12) {
      placement = "left";
      cardLeft = rect.left - cardWidth - gap;
      cardTop = Math.min(Math.max(16, rect.top + 20), viewport.h - estHeight - 16);
    } else if (spaceRight >= cardWidth + gap + 12) {
      placement = "right";
      cardLeft = rect.left + rect.width + gap;
      cardTop = Math.min(Math.max(16, rect.top + 20), viewport.h - estHeight - 16);
    }
  }

  const isLast = safeIndex === steps.length - 1;

  return (
    <div className="tour-root" role="dialog" aria-modal="true" aria-labelledby="tour-step-title">
      <div className="tour-backdrop" onClick={onClose} aria-hidden="true" />
      {rect && (
        <div
          className="tour-spotlight"
          aria-hidden="true"
          style={{
            top: `${rect.top}px`,
            left: `${rect.left}px`,
            width: `${rect.width}px`,
            height: `${rect.height}px`,
          }}
        />
      )}
      <div
        className={`tour-card tour-place-${placement}`}
        style={{ top: `${cardTop}px`, left: `${cardLeft}px`, width: `${cardWidth}px` }}
      >
        <div className="tour-card-top">
          <span className="tour-step-badge">Bước {safeIndex + 1} / {steps.length}</span>
          <button type="button" className="tour-skip" onClick={onClose}>Bỏ qua</button>
        </div>
        <h3 id="tour-step-title">{current.title}</h3>
        <p>{current.body}</p>
        <div className="tour-card-actions">
          <div className="tour-dots" aria-hidden="true">
            {steps.map((s, idx) => (
              <i key={s.id} data-active={idx === safeIndex} />
            ))}
          </div>
          <div className="tour-buttons">
            {safeIndex > 0 && (
              <button type="button" className="secondary" onClick={() => setIndex(safeIndex - 1)}>
                Quay lại
              </button>
            )}
            <button
              type="button"
              className="primary"
              onClick={() => {
                if (isLast) onClose();
                else setIndex(safeIndex + 1);
              }}
            >
              {isLast ? "Bắt đầu dùng" : "Tiếp theo →"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
