"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./landing.module.css";

export function FeatureGrid({ children }: { children: ReactNode }) {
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

  return <ul className={styles.featureGrid} ref={grid}>{children}</ul>;
}
