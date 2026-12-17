"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { recapUrls, RecapStage, usePreload } from "@/recap/stage";
import { buildTimeline } from "@/recap/timeline";
import type { RecapData } from "@/recap/types";
import { WallPlayer, type PlayerHandle } from "@/wall/player";
import type { WallManifest } from "@/wall/types";

declare global {
  interface Window {
    __lpw?: {
      ready: boolean;
      error: string | null;
      total: number;
      loaded: number;
      shown: number;
      /** recap videos: length in seconds */
      duration?: number;
      /** advance the virtual clock by dt seconds */
      step: (dt: number) => void;
    };
  }
}

/**
 * Headless page the worker records frame by frame. The clock only moves when the worker calls
 * window.__lpw.step(), so a slow machine still produces a smooth video.
 */
export function RenderApp() {
  const [manifest, setManifest] = useState<WallManifest | null>(null);
  const [recap, setRecap] = useState<RecapData | null>(null);
  const player = useRef<PlayerHandle>(null);
  const shown = useRef(new Set<string>());
  const loaded = useRef(0);

  useEffect(() => {
    const api = { ready: false, error: null as string | null, total: 0, loaded: 0, shown: 0, step: (dt: number) => player.current?.advance(dt) };
    window.__lpw = api;
    const q = new URLSearchParams(location.search);
    fetch(`/api/render/manifest?export=${encodeURIComponent(q.get("export") ?? "")}&token=${encodeURIComponent(q.get("token") ?? "")}`, { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error(`manifest ${r.status}`);
        const body = await r.json();
        if (body.recap) {
          setRecap(body.recap as RecapData);
          return;
        }
        const m = body as WallManifest;
        api.total = m.photos.length;
        setManifest(m);
        if (!m.photos.length) api.error = "No photos to render.";
      })
      .catch((e) => (api.error = String(e)));
  }, []);

  const onReady = (_id: string, total: number, n: number) => {
    loaded.current = n;
    const api = window.__lpw!;
    api.loaded = n;
    if (n >= total) document.fonts.ready.then(() => (api.ready = true));
  };

  if (recap) return <RecapRender data={recap} />;
  if (!manifest) return <main className="h-dvh w-dvw bg-black" />;
  return (
    <main className="h-dvh w-dvw cursor-none overflow-hidden">
      <WallPlayer
        ref={player}
        manifest={manifest}
        mode="render"
        hideQr
        seed={1}
        concurrency={8}
        onReady={onReady}
        onShown={(id) => {
          shown.current.add(id);
          window.__lpw!.shown = shown.current.size;
        }}
      />
    </main>
  );
}

/** The recap video, one frame per step(): the worker moves the clock, so nothing is ever dropped. */
function RecapRender({ data }: { data: RecapData }) {
  const tl = useMemo(() => buildTimeline(data), [data]);
  const urls = useMemo(() => recapUrls(data, tl), [data, tl]);
  const loaded = usePreload(urls, 8);
  const [t, setT] = useState(0);
  const clock = useRef(0);
  useEffect(() => {
    const api = window.__lpw!;
    api.total = urls.length;
    api.duration = tl.duration;
    api.step = (dt: number) => {
      clock.current += dt;
      flushSync(() => setT(clock.current));
      api.shown = Math.min(api.total, Math.round((clock.current / Math.max(1, tl.duration)) * api.total));
    };
    if (!tl.duration) api.error = "The recap has nothing to play. Add a scene with photos.";
  }, [tl, urls]);
  useEffect(() => {
    const api = window.__lpw!;
    api.loaded = loaded;
    if (loaded >= urls.length) document.fonts.ready.then(() => (api.ready = true));
  }, [loaded, urls.length]);
  return (
    <main className="h-dvh w-dvw cursor-none overflow-hidden bg-black">
      <RecapStage data={data} tl={tl} t={t} className="h-full w-full" />
    </main>
  );
}
