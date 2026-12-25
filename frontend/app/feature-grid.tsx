"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./landing.module.css";

export type FeatureItem = {
  title: string;
  description: string;
  icon: string;
  image: string;
  windowLabel: string;
};

export type FeatureSlot = {
  id: string;
  tag: string;
  items: readonly [FeatureItem, FeatureItem];
};

const SLIDE_MS = 4500;

function FeatureCard({ slot, slotIndex }: { slot: FeatureSlot; slotIndex: number }) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let intervalId: ReturnType<typeof setInterval> | undefined;
    const delayId = setTimeout(() => {
      setActiveIdx(i => (i + 1) % 2);
      intervalId = setInterval(() => setActiveIdx(i => (i + 1) % 2), SLIDE_MS);
    }, SLIDE_MS + slotIndex * 1100);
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
      data-paused={paused}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={e => {
        if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false);
      }}
    >
      <div className={styles.featureCardHeader}>
        <span className={styles.featureSlotTag}>0{slotIndex + 1} · {slot.tag}</span>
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

      <div className={styles.featureViewport}>
        <div
          className={styles.featureTrack}
          style={{ transform: `translate3d(-${activeIdx * 50}%, 0, 0)` }}
        >
          {slot.items.map((item, idx) => (
            <div key={item.title} className={styles.featureSlide} aria-hidden={idx !== activeIdx}>
              <div className={styles.featureCopy}>
                <div className={styles.featureIcon} aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                    <path d={item.icon} />
                  </svg>
                </div>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </div>
              <div className={styles.featurePreview}>
                <div className={styles.previewWindow}>
                  <div className={styles.previewWindowBar} aria-hidden="true">
                    <span className={styles.windowDots}><i /><i /><i /></span>
                    <span className={styles.windowLabel}>{item.windowLabel}</span>
                  </div>
                  <div className={styles.previewImageWrap}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.image}
                      alt={`Giao diện thực tế: ${item.title}`}
                      loading="lazy"
                      className={styles.previewImage}
                    />
                  </div>
                </div>
              </div>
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
    }, { threshold: 0.35 });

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
