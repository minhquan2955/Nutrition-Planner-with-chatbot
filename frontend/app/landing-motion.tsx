"use client";

import Lenis from "lenis";
import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LUCIDE_STROKE } from "./icons";
import styles from "./landing.module.css";

export function LandingMotion({ workspace = false }: { workspace?: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const pausedByUser = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let scroller: Lenis | undefined;

    function syncPlayback() {
      if (!motionPreference.matches && !document.hidden && !pausedByUser.current) {
        void videoRef.current?.play().catch(() => undefined);
      } else {
        videoRef.current?.pause();
      }
    }
    function onPreferenceChange() {
      scroller?.destroy();
      if (!workspace && !motionPreference.matches) {
        scroller = new Lenis({ autoRaf: true, lerp: 0.115 });
      }
      syncPlayback();
    }
    onPreferenceChange();
    motionPreference.addEventListener("change", onPreferenceChange);
    document.addEventListener("visibilitychange", syncPlayback);
    return () => {
      scroller?.destroy();
      motionPreference.removeEventListener("change", onPreferenceChange);
      document.removeEventListener("visibilitychange", syncPlayback);
    };
  }, [workspace]);

  function togglePlayback() {
    const video = videoRef.current;
    if (!video) return;

    pausedByUser.current = !video.paused;
    if (video.paused) void video.play().catch(() => undefined);
    else video.pause();
  }

  return <>
    <div className={styles.landscape} aria-hidden="true">
      <video ref={videoRef} className={styles.video}
        src="/landing/motionsites-background-0d05813f.mp4" poster="/landing/motion-poster.webp"
        loop muted playsInline preload="none"
        onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)} onError={() => setUnavailable(true)} />
      <div className={styles.scrim} />
    </div>
    {!workspace && !unavailable && <button type="button" className={`${styles.cut} ${styles.glass} ${styles.motion} ${styles.enter}`}
      aria-label={playing ? "Tạm dừng video nền" : "Phát video nền"} onClick={togglePlayback}>
      {playing ? <Pause size={18} strokeWidth={LUCIDE_STROKE} aria-hidden="true" /> : <Play size={18} strokeWidth={LUCIDE_STROKE} aria-hidden="true" />}
    </button>}
  </>;
}
