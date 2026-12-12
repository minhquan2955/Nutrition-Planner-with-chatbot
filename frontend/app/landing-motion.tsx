"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./landing.module.css";

export function LandingMotion() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!motionPreference.matches) void video.play().catch(() => undefined);

    function pauseOnReducedMotion(event: MediaQueryListEvent) {
      if (event.matches) videoRef.current?.pause();
    }

    motionPreference.addEventListener("change", pauseOnReducedMotion);
    return () => motionPreference.removeEventListener("change", pauseOnReducedMotion);
  }, []);

  function togglePlayback() {
    const video = videoRef.current;
    if (!video) return;

    if (video.paused) void video.play().catch(() => undefined);
    else video.pause();
  }

  return <>
    <video ref={videoRef} className={styles.video}
      src="/landing/motionsites-background-0d05813f.mp4" poster="/landing/motion-poster.webp"
      loop muted playsInline preload="none" aria-hidden="true"
      onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)} onError={() => setUnavailable(true)} />
    {!unavailable && <button type="button" className={`${styles.cut} ${styles.glass} ${styles.motion} ${styles.enter}`}
      aria-label={playing ? "Tạm dừng video nền" : "Phát video nền"} onClick={togglePlayback}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {playing ? <path d="M9 5v14m6-14v14" /> : <path d="m9 5 11 7-11 7V5Z" />}
      </svg>
    </button>}
  </>;
}
