"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./landing.module.css";

export type FeatureItem = {
  title: string;
  description: string;
  icon: string;
  preview: ReactNode;
};

export type FeatureSlot = {
  id: string;
  tag: string;
  items: readonly [FeatureItem, FeatureItem];
};

function FeatureCard({ slot, slotIndex }: { slot: FeatureSlot; slotIndex: number }) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let intervalId: ReturnType<typeof setInterval> | undefined;
    const delayId = setTimeout(() => {
      setActiveIdx(i => (i + 1) % 2);
      intervalId = setInterval(() => setActiveIdx(i => (i + 1) % 2), 2000);
    }, 2000 + slotIndex * 650);
    return () => {
      clearTimeout(delayId);
      if (intervalId) clearInterval(intervalId);
    };
  }, [paused, slotIndex]);

  return (
    <li
      className={styles.featureCard}
      id={slot.id}
      tabIndex={-1}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={e => {
        if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false);
      }}
    >
      <div className={styles.featureCopy}>
        <div className={styles.featureCardTop}>
          <div className={styles.featureIconStack} aria-hidden="true">
            {slot.items.map((item, idx) => (
              <div
                key={item.title}
                className={`${styles.featureIcon} ${styles.featureSlide} ${idx === activeIdx ? styles.featureSlideActive : ""}`}
              >
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d={item.icon} />
                </svg>
              </div>
            ))}
          </div>
          <div className={styles.featurePager} role="group" aria-label={`Chuyển tính năng trong khung ${slot.tag}`}>
            {slot.items.map((item, idx) => (
              <button
                key={item.title}
                type="button"
                aria-label={item.title}
                aria-pressed={idx === activeIdx}
                onClick={() => setActiveIdx(idx)}
              />
            ))}
          </div>
        </div>
        <div className={styles.featureTextStack}>
          {slot.items.map((item, idx) => (
            <div
              key={item.title}
              className={`${styles.featureTextPane} ${styles.featureSlide} ${idx === activeIdx ? styles.featureSlideActive : ""}`}
              aria-hidden={idx !== activeIdx}
            >
              <h3>{item.title}</h3>
              <p>{item.description}</p>
            </div>
          ))}
        </div>
      </div>
      <div className={styles.featurePreview} aria-hidden="true">
        <div className={styles.previewStack}>
          {slot.items.map((item, idx) => (
            <div
              key={item.title}
              className={`${styles.previewContent} ${styles.featureSlide} ${idx === activeIdx ? styles.featureSlideActive : ""}`}
            >
              {item.preview}
            </div>
          ))}
        </div>
      </div>
    </li>
  );
}

export function FeatureGrid({ slots }: { slots: readonly FeatureSlot[] }) {
  const grid = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!grid.current || !("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        target.setAttribute("data-preview-visible", "");
        observer.unobserve(target);
      }
    }, { threshold: 0.55 });

    for (const preview of grid.current.querySelectorAll(`.${styles.featurePreview}`)) {
      observer.observe(preview);
    }
    return () => observer.disconnect();
  }, []);

  return (
    <ul className={styles.featureGrid} ref={grid}>
      {slots.map((slot, idx) => (
        <FeatureCard key={slot.id} slot={slot} slotIndex={idx} />
      ))}
    </ul>
  );
}
