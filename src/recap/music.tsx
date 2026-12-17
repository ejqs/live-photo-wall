"use client";

import { useEffect, useRef } from "react";
import { END_FADE } from "./timeline";

/**
 * The recap's song, kept in step with the recap clock. It loops if the recap is longer than the
 * song and fades out with the picture. Browsers may refuse to start sound without a click first;
 * `onBlocked` says so.
 */
export function RecapMusic({ url, volume, t, duration, playing, onBlocked }: { url: string | null; volume: number; t: number; duration: number; playing: boolean; onBlocked?: (blocked: boolean) => void }) {
  const audio = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const a = audio.current;
    if (!a || !url) return;
    const end = Math.min(1, Math.max(0, (duration - t) / (END_FADE + 1.5)));
    a.volume = Math.max(0, Math.min(1, volume * end));
    const want = a.duration && isFinite(a.duration) ? t % a.duration : t;
    if (!playing || t >= duration || t < 0) {
      if (!a.paused) a.pause();
      if (!playing && Math.abs(a.currentTime - want) > 0.05 && t >= 0) a.currentTime = want;
      return;
    }
    if (Math.abs(a.currentTime - want) > 0.35) a.currentTime = want;
    if (a.paused)
      a.play().then(
        () => onBlocked?.(false),
        () => onBlocked?.(true),
      );
  }, [url, volume, t, duration, playing, onBlocked]);
  if (!url) return null;
  return <audio ref={audio} src={url} preload="auto" loop />;
}
