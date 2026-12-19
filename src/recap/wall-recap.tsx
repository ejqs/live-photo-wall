"use client";

import { useEffect, useMemo, useState } from "react";
import { clockOffset, syncClock } from "@/wall/countdown";
import { RecapMusic } from "./music";
import { recapUrls, RecapStage, usePreload } from "./stage";
import { buildTimeline } from "./timeline";
import type { RecapData } from "./types";

/**
 * The recap over a wall, when the hosts press Play (Recap page or stats screen). Every wall plays it
 * from the same server moment, so several screens stay together, then the wall comes back.
 */
export function WallRecap({ wallKey, live }: { wallKey: string; live: { startedAt: number; duration: number } }) {
  const [data, setData] = useState<RecapData | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const end = live.startedAt + live.duration * 1000 + 2000;
  // a wall that (re)loads after the recap finished doesn't download it again
  const [over] = useState(() => Date.now() > end + 3000);
  useEffect(() => syncClock(), []);
  useEffect(() => {
    if (over) return;
    let stop = false;
    fetch(`/api/wall/recap?key=${encodeURIComponent(wallKey)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => !stop && setData(d))
      .catch(() => {});
    return () => {
      stop = true;
    };
  }, [wallKey, live.startedAt, over]);
  useEffect(() => {
    if (over) return;
    let raf = 0;
    const tick = () => {
      setNow(Date.now());
      if (Date.now() + clockOffset() < end) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [over, end]);
  const tl = useMemo(() => (data ? buildTimeline(data) : null), [data]);
  const urls = useMemo(() => (data && tl ? recapUrls(data, tl) : []), [data, tl]);
  usePreload(urls, 6);
  const t = (now + clockOffset() - live.startedAt) / 1000;
  const duration = tl?.duration ?? live.duration;
  if (over || t > duration + 0.5) return null;
  // the wall fades to black in the second before the recap starts
  const cover = Math.min(1, Math.max(0, t + 1.2));
  if (cover <= 0) return null;
  const musicUrl = data?.recap.musicAssetId ? (data.assets[data.recap.musicAssetId] ?? null) : null;
  return (
    <div className="fixed inset-0 z-40 bg-black" style={{ opacity: t > duration ? 0 : cover }}>
      {data && tl && t >= 0 && <RecapStage data={data} tl={tl} t={t} className="h-full w-full" />}
      {data && <RecapMusic url={musicUrl} volume={data.recap.musicVolume} t={t} duration={duration} playing={t >= 0} />}
    </div>
  );
}
