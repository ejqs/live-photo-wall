"use client";

import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef } from "react";
import { FALLING_PHOTOS, WHITEN_AND_DROP, checkEffect, type FlowLayout, type MotionDoc } from "@/wallmotion";
import { DEFAULT_FALL } from "@/lib/settings-types";
import { DesignOverlay, FontFaces } from "./design-overlay";
import { ENGINE_CSS, WallEngine, type Reservation } from "./engine";
import { FALL_CSS, FallEngine, type Box } from "./fall-engine";
import { COVER_SELECTOR, QR_SELECTOR, SAFE_SELECTOR, TEXT_SELECTOR, coveredCells, qrCells } from "./qr-cell";
import { imgUrl, type EngineView, type WallManifest, type WallPhoto } from "./types";

export type PlayerHandle = {
  engine: () => EngineView | null;
  reserve: (photoId: string, lead: number, hold: number) => Reservation | null;
  /** advance the virtual clock (render mode) */
  advance: (seconds: number) => void;
  readyCount: () => number;
};

export type PlayerProps = {
  manifest: WallManifest;
  mode?: "live" | "render";
  hideQr?: boolean;
  seed?: number;
  /** override the effect (live preview of unsaved motion) */
  effectOverride?: { doc: MotionDoc; params: Record<string, number> } | null;
  onReady?: (photoId: string, total: number, ready: number) => void;
  onShown?: (photoId: string) => void;
  onWarning?: (w: string | null) => void;
  /** a photo could not be downloaded or decoded after several tries; it stays out of the rotation */
  onFailed?: (photoId: string) => void;
  /** at most this many images download at once */
  concurrency?: number;
  /**
   * Something covers the whole wall (the pubmat, the recap): the photos stand still and the wall's
   * clock stops, so no new guest photo makes its first appearance where nobody can see it.
   */
  paused?: boolean;
};

/**
 * The engines' clock in live mode: real seconds, minus the time spent paused. While paused it stands
 * still, so swaps and holds carry on from where they were once the wall shows again.
 */
function usePausableClock(mode: "live" | "render", paused: boolean) {
  const st = useRef({ on: false, since: 0, total: 0 });
  /** render mode: the virtual clock the worker moves with advance() */
  const renderClock = useRef(0);
  useEffect(() => {
    const s = st.current;
    const t = performance.now() / 1000;
    if (paused && !s.on) st.current = { on: true, since: t, total: s.total };
    else if (!paused && s.on) st.current = { on: false, since: 0, total: s.total + (t - s.since) };
  }, [paused]);
  return useMemo(
    () => ({
      now: () => (mode === "render" ? renderClock.current : (st.current.on ? st.current.since : performance.now() / 1000) - st.current.total),
      paused: () => st.current.on,
      /** engine time to real performance.now() seconds */
      toReal: (t: number) => (mode === "render" ? t : t + st.current.total),
      advance: (seconds: number) => (renderClock.current += seconds),
    }),
    [mode],
  );
}

export function resolveEffect(manifest: WallManifest): { doc: MotionDoc; params: Record<string, number>; warning: string | null } {
  const res = checkEffect(manifest.motion.effect);
  if (res.ok) return { doc: res.doc, params: manifest.motion.params, warning: null };
  return { doc: WHITEN_AND_DROP, params: {}, warning: `Effect "${manifest.motion.effectName}" could not play; using the built-in effect.` };
}

/**
 * Which flowing layout the wall plays, or null for the grid. The "Falling photos" wall style plays the
 * chosen effect's `layout` block when it has one, otherwise the built-in falling photos.
 */
export function resolveFlow(
  manifest: WallManifest,
  effectOverride?: PlayerProps["effectOverride"],
): { layout: FlowLayout; params: Record<string, number> } | null {
  if (manifest.motion.layout !== "fall") return null;
  const effect = effectOverride ?? resolveEffect(manifest);
  if (effect.doc.layout) return { layout: effect.doc.layout, params: effect.params };
  return { layout: FALLING_PHOTOS.layout!, params: {} };
}

/** The wall: a grid of swapping cells, or a free flow of photos (Motion page, "Wall style"). */
export const WallPlayer = forwardRef<PlayerHandle, PlayerProps>(function WallPlayer(props, ref) {
  return props.manifest.motion.layout === "fall" ? <FallPlayer ref={ref} {...props} /> : <GridPlayer ref={ref} {...props} />;
});

/**
 * Download and decode photos in the background, a few at a time. Only fully decoded photos are
 * handed to the engine, so nothing ever pops in half loaded. Returns a cancel function.
 */
function loadPhotos(
  photos: WallPhoto[],
  state: { ready: Set<string>; loading: Set<string> },
  concurrency: number,
  onReady: (id: string, readyCount: number) => void,
  onFailed: (id: string) => void,
) {
  const queue = photos.filter((p) => !state.ready.has(p.id) && !state.loading.has(p.id));
  let cancelled = false;
  const next = async (): Promise<void> => {
    const p = queue.shift();
    if (!p || cancelled) return;
    state.loading.add(p.id);
    for (let attempt = 0; attempt < 4 && !cancelled; attempt++) {
      try {
        const img = new Image();
        img.decoding = "async";
        img.src = imgUrl("view", p.hash);
        await img.decode();
        state.ready.add(p.id);
        onReady(p.id, state.ready.size);
        break;
      } catch {
        if (attempt === 3) onFailed(p.id);
        else await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      }
    }
    state.loading.delete(p.id);
    return next();
  };
  void Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, () => next()));
  return () => {
    cancelled = true;
  };
}

const GridPlayer = forwardRef<PlayerHandle, PlayerProps>(function GridPlayer(
  { manifest, mode = "live", hideQr, seed, effectOverride, onReady, onShown, onWarning, onFailed, concurrency = 6, paused = false },
  ref,
) {
  const gridRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<WallEngine | null>(null);
  const loading = useRef(new Set<string>());
  const readyRef = useRef(new Set<string>());
  const cbs = useRef({ onReady, onShown, onWarning, onFailed });
  useLayoutEffect(() => {
    cbs.current = { onReady, onShown, onWarning, onFailed };
  });

  const effect = useMemo(() => {
    const e = effectOverride ? { ...effectOverride, warning: null } : resolveEffect(manifest);
    // a layout effect only plays on the "Falling photos" wall style; the grid keeps its swaps
    if (e.doc.layout) return { doc: WHITEN_AND_DROP, params: {}, warning: null };
    return e;
  }, [manifest, effectOverride]);

  const wallClock = usePausableClock(mode, paused);
  const now = wallClock.now;

  // create the engine once
  useEffect(() => {
    const root = gridRef.current!;
    const engine = new WallEngine(
      root,
      { doc: effect.doc, sliders: manifest.motion.sliders, params: effect.params },
      { mode, seed, onShown: (id) => cbs.current.onShown?.(id) },
    );
    engineRef.current = engine;
    let raf = 0;
    if (mode === "live") {
      const loop = () => {
        if (!wallClock.paused()) engine.tick(wallClock.now());
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }
    return () => {
      cancelAnimationFrame(raf);
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setMotion({ doc: effect.doc, sliders: manifest.motion.sliders, params: effect.params });
    cbs.current.onWarning?.(effect.warning);
  }, [effect, manifest.motion.sliders]);

  useEffect(() => {
    engineRef.current?.setLook(manifest.design.gap, manifest.design.radius);
  }, [manifest.design.gap, manifest.design.radius]);

  useEffect(() => {
    engineRef.current?.setGrid(manifest.wall.cols, manifest.wall.rows, now());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manifest.wall.cols, manifest.wall.rows]);

  // the QR card's cell stays free of photos
  const qrHidden = !!hideQr || !manifest.wall.showQr;
  const blocked = useMemo(
    () => qrCells(manifest.design, manifest.wall.cols, manifest.wall.rows, qrHidden).join(","),
    [manifest.design, manifest.wall.cols, manifest.wall.rows, qrHidden],
  );
  useEffect(() => {
    engineRef.current?.setBlocked(blocked ? blocked.split(",").map(Number) : [], now());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocked, manifest.wall.cols, manifest.wall.rows]);

  // a floating QR card covers parts of some cells: only roster photos play there
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = () => {
      const engine = engineRef.current;
      if (!engine) return;
      const cards = [...root.querySelectorAll<HTMLElement>(COVER_SELECTOR)].map((e) => e.getBoundingClientRect());
      const rects = engine.cellRects();
      engine.setRosterOnly(coveredCells(rects, cards), now());
      // safe zones: a guest photo's first appearance never lands in these cells
      const zones = [...root.querySelectorAll<HTMLElement>(SAFE_SELECTOR)].map((e) => e.getBoundingClientRect());
      engine.setSafe(coveredCells(rects, zones));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    const watch = () => root.querySelectorAll(`${COVER_SELECTOR}, ${SAFE_SELECTOR}`).forEach((e) => ro.observe(e));
    watch();
    measure();
    // a countdown can appear or disappear on its own: measure again (and once more after it eases in)
    let t: ReturnType<typeof setTimeout> | undefined;
    const mo = new MutationObserver(() => {
      watch();
      measure();
      clearTimeout(t);
      t = setTimeout(measure, 1400);
    });
    const overlay = root.querySelector("[data-lpw-overlay]");
    if (overlay) mo.observe(overlay, { childList: true });
    return () => {
      ro.disconnect();
      mo.disconnect();
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manifest.design, manifest.wall.cols, manifest.wall.rows, qrHidden]);

  // photo list + background download (only fully decoded photos enter the rotation)
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setPhotos(manifest.photos, manifest.playlist.order, now());
    const total = manifest.photos.length;
    return loadPhotos(
      manifest.photos,
      { ready: readyRef.current, loading: loading.current },
      concurrency,
      (id, n) => {
        engineRef.current?.markReady(id, now());
        cbs.current.onReady?.(id, total, n);
      },
      (id) => cbs.current.onFailed?.(id),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manifest.photos, manifest.playlist.order]);

  useImperativeHandle(ref, () => ({
    engine: () => engineRef.current,
    reserve: (id, lead, hold) => {
      const r = engineRef.current?.reserve(id, lead, hold, now()) ?? null;
      return r && { ...r, showAt: wallClock.toReal(r.showAt) };
    },
    advance: (s) => {
      engineRef.current?.tick(wallClock.advance(s));
    },
    readyCount: () => readyRef.current.size,
  }));

  return (
    <div ref={rootRef} className="relative size-full overflow-hidden select-none" style={{ background: manifest.design.background, containerType: "size" }}>
      <style dangerouslySetInnerHTML={{ __html: ENGINE_CSS }} />
      <FontFaces fonts={manifest.fonts} />
      <DesignOverlay behind design={manifest.design} fonts={manifest.fonts} assets={manifest.assets} qrUrl={null} />
      <div ref={gridRef} className="absolute inset-0" style={{ isolation: "isolate" }} />
      <DesignOverlay design={manifest.design} fonts={manifest.fonts} assets={manifest.assets} qrUrl={manifest.qrUrl} hideQr={qrHidden} hideCountdowns={mode === "render"} countdowns={manifest.countdowns} timers={manifest.timers} grid={manifest.wall} />
    </div>
  );
});

/** Rectangles of the elements matching `selector`, in px relative to `root`. */
function boxes(root: HTMLElement, selector: string): Box[] {
  const r = root.getBoundingClientRect();
  return [...root.querySelectorAll<HTMLElement>(selector)].map((e) => {
    const b = e.getBoundingClientRect();
    return { x: b.left - r.left, y: b.top - r.top, w: b.width, h: b.height };
  });
}

/** The flowing wall: no grid, photos drift by and new guest photos grow big for a moment. */
const FallPlayer = forwardRef<PlayerHandle, PlayerProps>(function FallPlayer(
  { manifest, mode = "live", hideQr, seed, effectOverride, onReady, onShown, onFailed, onWarning, concurrency = 6, paused = false },
  ref,
) {
  const stageRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<FallEngine | null>(null);
  const loading = useRef(new Set<string>());
  const readyRef = useRef(new Set<string>());
  const cbs = useRef({ onReady, onShown, onFailed, onWarning });
  useLayoutEffect(() => {
    cbs.current = { onReady, onShown, onFailed, onWarning };
  });
  const wallClock = usePausableClock(mode, paused);
  const now = wallClock.now;

  useEffect(() => {
    const engine = new FallEngine(stageRef.current!, { mode, seed, onShown: (id) => cbs.current.onShown?.(id) });
    engineRef.current = engine;
    let raf = 0;
    if (mode === "live") {
      const loop = () => {
        if (!wallClock.paused()) engine.tick(wallClock.now());
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }
    return () => {
      cancelAnimationFrame(raf);
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flow = useMemo(() => resolveFlow(manifest, effectOverride), [manifest, effectOverride]);
  const fall = useMemo(() => ({ ...DEFAULT_FALL, ...manifest.motion.fall }), [manifest.motion.fall]);
  useEffect(() => {
    // a broken custom effect falls back to the built-in falling photos; say so like the grid does
    cbs.current.onWarning?.(effectOverride ? null : resolveEffect(manifest).warning);
    if (!flow) return;
    engineRef.current?.setFlow({
      layout: flow.layout,
      vars: {
        ...manifest.motion.sliders,
        fallSpeed: fall.speed,
        fallTilt: fall.tilt,
        growTo: fall.grow,
        growHold: fall.hold,
        maxAtOnce: fall.maxAtOnce,
        ...flow.params,
      },
      caption: fall.caption,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow, fall, manifest.motion.sliders]);

  useEffect(() => {
    engineRef.current?.setLook(manifest.design.gap, manifest.design.radius);
  }, [manifest.design.gap, manifest.design.radius]);

  useEffect(() => {
    engineRef.current?.setGrid(manifest.wall.cols, manifest.wall.rows);
  }, [manifest.wall.cols, manifest.wall.rows]);

  // protected layers push falling photos aside; the QR card doesn't (photos pass under it), but a new photo never grows over it;
  // safe zones keep new photos out
  const qrHidden = !!hideQr || !manifest.wall.showQr;
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = () => {
      engineRef.current?.setObstacles(boxes(root, `${COVER_SELECTOR}:not(${QR_SELECTOR})`));
      engineRef.current?.setSafe(boxes(root, SAFE_SELECTOR));
      engineRef.current?.setAvoid(boxes(root, `${TEXT_SELECTOR}, ${QR_SELECTOR}`));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    const watch = () => root.querySelectorAll(`${COVER_SELECTOR}, ${QR_SELECTOR}, ${SAFE_SELECTOR}, ${TEXT_SELECTOR}`).forEach((e) => ro.observe(e));
    watch();
    measure();
    // a countdown can appear or disappear on its own: measure again (and once more after it eases in)
    let t: ReturnType<typeof setTimeout> | undefined;
    const mo = new MutationObserver(() => {
      watch();
      measure();
      clearTimeout(t);
      t = setTimeout(measure, 1400);
    });
    const overlay = root.querySelector("[data-lpw-overlay]");
    if (overlay) mo.observe(overlay, { childList: true });
    return () => {
      ro.disconnect();
      mo.disconnect();
      clearTimeout(t);
    };
  }, [manifest.design, manifest.wall.cols, manifest.wall.rows, qrHidden]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setPhotos(manifest.photos, manifest.playlist.order);
    const total = manifest.photos.length;
    return loadPhotos(
      manifest.photos,
      { ready: readyRef.current, loading: loading.current },
      concurrency,
      (id, n) => {
        engineRef.current?.markReady(id);
        cbs.current.onReady?.(id, total, n);
      },
      (id) => cbs.current.onFailed?.(id),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manifest.photos, manifest.playlist.order]);

  useImperativeHandle(ref, () => ({
    engine: () => engineRef.current,
    reserve: (id, lead, hold) => {
      const r = engineRef.current?.reserve(id, lead, hold, now()) ?? null;
      return r && { ...r, showAt: wallClock.toReal(r.showAt) };
    },
    advance: (s) => {
      engineRef.current?.tick(wallClock.advance(s));
    },
    readyCount: () => readyRef.current.size,
  }));

  return (
    <div ref={rootRef} className="relative size-full overflow-hidden select-none" style={{ background: manifest.design.background, containerType: "size" }}>
      <style dangerouslySetInnerHTML={{ __html: FALL_CSS }} />
      <FontFaces fonts={manifest.fonts} />
      <DesignOverlay behind design={manifest.design} fonts={manifest.fonts} assets={manifest.assets} qrUrl={null} />
      <div ref={stageRef} className="absolute inset-0" style={{ isolation: "isolate" }} />
      <DesignOverlay design={manifest.design} fonts={manifest.fonts} assets={manifest.assets} qrUrl={manifest.qrUrl} hideQr={qrHidden} hideCountdowns={mode === "render"} countdowns={manifest.countdowns} timers={manifest.timers} grid={manifest.wall} />
    </div>
  );
});
