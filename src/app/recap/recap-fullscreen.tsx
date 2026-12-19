"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RecapMusic } from "@/recap/music";
import { RecapStage, recapUrls, usePreload } from "@/recap/stage";
import { buildTimeline, fmtTime } from "@/recap/timeline";
import type { RecapData } from "@/recap/types";

/**
 * Full screen recap with sound. Press Play (the click lets the browser play music), F for full
 * screen, Space to pause, R to start over.
 */
export function RecapFullscreen({ data }: { data: RecapData }) {
  const tl = useMemo(() => buildTimeline(data), [data]);
  const urls = useMemo(() => recapUrls(data, tl), [data, tl]);
  const loaded = usePreload(urls, 6);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const tRef = useRef(0);
  useEffect(() => {
    tRef.current = t;
  }, [t]);
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const next = tRef.current + (now - last) / 1000;
      last = now;
      setT(Math.min(next, tl.duration));
      if (next >= tl.duration) return setPlaying(false);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, tl.duration]);
  const play = useCallback(() => {
    setStarted(true);
    if (tRef.current >= tl.duration) setT(0);
    setPlaying(true);
    document.documentElement.requestFullscreen?.().catch(() => {});
  }, [tl.duration]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        if (playing) setPlaying(false);
        else play();
      } else if (e.key === "r" || e.key === "R") {
        setT(0);
      } else if (e.key === "f" || e.key === "F") {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else document.documentElement.requestFullscreen?.().catch(() => {});
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [playing, play]);
  const musicUrl = data.recap.musicAssetId ? (data.assets[data.recap.musicAssetId] ?? null) : null;
  const ready = loaded >= urls.length;
  return (
    <main className={started && playing ? "h-dvh w-dvw cursor-none overflow-hidden bg-black" : "h-dvh w-dvw overflow-hidden bg-black"}>
      {started && <RecapStage data={data} tl={tl} t={t} className="h-full w-full" />}
      <RecapMusic url={musicUrl} volume={data.recap.musicVolume} t={t} duration={tl.duration} playing={playing} />
      {!playing && (
        <div className="fixed inset-0 flex flex-col items-center justify-center gap-4 bg-black/60 text-zinc-100">
          <button
            type="button"
            onClick={play}
            disabled={!tl.duration}
            className="rounded-full bg-white px-8 py-3 text-lg font-semibold text-black disabled:opacity-50"
          >
            {t > 0 && t < tl.duration ? "Resume" : started ? "Play again" : "Play the recap"}
          </button>
          <p className="text-sm text-zinc-400">
            {tl.duration ? `${fmtTime(tl.duration)} long` : "Nothing to play yet: add scenes on the Recap page."}
            {ready ? "" : ` · loading photos ${loaded}/${urls.length}`}
          </p>
          <p className="text-xs text-zinc-500">Space pauses · R starts over · F full screen</p>
        </div>
      )}
    </main>
  );
}
