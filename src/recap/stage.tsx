"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { SYSTEM_FONTS } from "@/lib/settings-types";
import { FontFaces, fontCss } from "@/wall/design-overlay";
import { imgUrl } from "@/wall/types";
import {
  COLLAGE_HOLD,
  PHOTO_FADE,
  activeScenes,
  clamp01,
  collagePages,
  easeInOut,
  easeOut,
  hashString,
  masterOpacity,
  rng,
  type Timeline,
  type TimedScene,
} from "./timeline";
import type { RecapData, RecapMotion, RecapPhoto, RecapPhotosScene } from "./types";

/** Every image url the recap plays, so a player can download them all before it starts. */
export function recapUrls(data: RecapData, tl: Timeline): string[] {
  const urls = new Set<string>();
  const bg = data.recap.backgroundAssetId ? data.assets[data.recap.backgroundAssetId] : null;
  if (bg) urls.add(bg);
  for (const s of tl.scenes) {
    if (s.scene.type === "title" && s.scene.imageAssetId && data.assets[s.scene.imageAssetId]) urls.add(data.assets[s.scene.imageAssetId]);
    if (s.scene.type === "image" && s.scene.assetId && data.assets[s.scene.assetId]) urls.add(data.assets[s.scene.assetId]);
    const mosaic = s.scene.type === "photos" && s.scene.style === "mosaic";
    for (const p of s.photos) {
      urls.add(imgUrl("thumb", p.hash));
      if (!mosaic) urls.add(imgUrl("view", p.hash));
    }
  }
  return [...urls];
}

/** Downloads and decodes the urls (a few at a time). Returns how many are ready. */
export function usePreload(urls: string[], concurrency = 6) {
  const [state, setState] = useState({ key: "", n: 0 });
  const keep = useRef<HTMLImageElement[]>([]);
  const key = urls.join("|");
  useEffect(() => {
    let cancelled = false;
    let done = 0;
    let next = 0;
    const list = key ? key.split("|") : [];
    keep.current = [];
    const one = () => {
      if (cancelled || next >= list.length) return;
      const url = list[next++];
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      keep.current.push(img);
      img
        .decode()
        .catch(() => {})
        .finally(() => {
          if (cancelled) return;
          setState({ key, n: ++done });
          one();
        });
    };
    for (let i = 0; i < Math.min(concurrency, list.length); i++) one();
    return () => {
      cancelled = true;
    };
  }, [key, concurrency]);
  return state.key === key ? state.n : 0;
}

/**
 * The recap at time t (seconds). A pure picture of the moment: the live player moves t with the
 * clock, the MP4 renderer moves it one frame at a time, and the editor scrubs it.
 */
export function RecapStage({ data, tl, t, className, style }: { data: RecapData; tl: Timeline; t: number; className?: string; style?: CSSProperties }) {
  const box = useRef<HTMLDivElement>(null);
  const [aspect, setAspect] = useState(16 / 9);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => el.clientHeight && setAspect(el.clientWidth / el.clientHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const font = fontCss(data.recap.font, data.fonts);
  return (
    <div ref={box} className={className} style={{ position: "relative", overflow: "hidden", background: "#000", containerType: "size", ...style }}>
      <FontFaces fonts={data.fonts} />
      <div style={{ position: "absolute", inset: 0, opacity: masterOpacity(tl, t) }}>
        {activeScenes(tl, t).map(({ s, local, opacity }) => (
          <div key={`${s.index}-${s.scene.id}`} style={{ position: "absolute", inset: 0, opacity }}>
            <SceneView s={s} local={local} data={data} font={font} aspect={aspect} />
          </div>
        ))}
      </div>
    </div>
  );
}

const fill: CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%" };
const sans = SYSTEM_FONTS.sans.css;
const shadow = "0 0.4cqh 2.4cqh rgba(0,0,0,.55)";

function SceneView({ s, local, data, font, aspect }: { s: TimedScene; local: number; data: RecapData; font: string; aspect: number }) {
  const sc = s.scene;
  const color = data.recap.textColor;
  if (sc.type === "title") {
    const img = sc.imageAssetId ? data.assets[sc.imageAssetId] : null;
    const asTitle = !!img && sc.imageRole === "title";
    const p = local / s.dur;
    const a = easeOut(local / 1.1);
    const b = easeOut((local - 0.5) / 1.1);
    const enter = `scale(${1.06 - 0.06 * easeOut(p * 1.4)}) translateY(${(1 - a) * 2}cqh)`;
    return (
      <div style={{ ...fill, background: sc.background }}>
        {img && !asTitle ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img} alt="" style={{ ...fill, objectFit: "cover", transform: `scale(${1.08 - 0.08 * p})` }} />
            <div style={{ ...fill, background: `rgba(0,0,0,${sc.dim ?? 0.35})` }} />
          </>
        ) : (
          <RecapBackground data={data} color={sc.background} />
        )}
        <div style={{ ...fill, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "2.2cqh", padding: "0 8cqw", textAlign: "center", color }}>
          {asTitle ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={img} alt={sc.text} style={{ maxWidth: "80cqw", maxHeight: sc.subtitle ? "56cqh" : "66cqh", objectFit: "contain", opacity: a, transform: enter, filter: "drop-shadow(0 0.6cqh 2.4cqh rgba(0,0,0,.45))" }} />
          ) : (
            <div style={{ fontFamily: font, fontSize: "min(13cqh, 11cqw)", lineHeight: 1.05, opacity: a, transform: enter, textShadow: shadow, whiteSpace: "pre-line" }}>{sc.text}</div>
          )}
          {sc.subtitle && (
            <div style={{ fontFamily: sans, fontSize: "min(3.8cqh, 4.6cqw)", fontWeight: 500, letterSpacing: "0.04em", opacity: b, transform: `translateY(${(1 - b) * 1.5}cqh)`, textShadow: shadow }}>{sc.subtitle}</div>
          )}
        </div>
      </div>
    );
  }
  if (sc.type === "image") {
    const src = data.assets[sc.assetId ?? ""];
    return (
      <div style={fill}>
        <ImageFrame src={src} blurSrc={src} p={local / s.dur} motion={sc.motion} fit={sc.fit} backdrop={sc.backdrop === "background" ? <RecapBackground data={data} /> : null} />
      </div>
    );
  }
  if (sc.type === "moment") {
    const photo = s.photos[0];
    const a = easeOut((local - 0.4) / 0.9);
    const b = easeOut((local - 0.8) / 0.9);
    return (
      <div style={fill}>
        <PhotoFrame photo={photo} p={local / s.dur} motion={sc.motion} data={data} />
        {(sc.title || sc.subtitle || (sc.showName && photo.name)) && (
          <>
            <div style={{ ...fill, background: "linear-gradient(to top, rgba(0,0,0,.72), rgba(0,0,0,0) 48%)" }} />
            <div style={{ position: "absolute", left: "6cqw", right: "6cqw", bottom: "7cqh", display: "flex", flexDirection: "column", gap: "1.2cqh", color }}>
              {sc.title && (
                <div style={{ fontFamily: font, fontSize: "min(9cqh, 9cqw)", lineHeight: 1.05, opacity: a, transform: `translateY(${(1 - a) * 2.5}cqh)`, textShadow: shadow }}>{sc.title}</div>
              )}
              {(sc.subtitle || (sc.showName && photo.name)) && (
                <div style={{ fontFamily: sans, fontSize: "min(3.2cqh, 4cqw)", fontWeight: 500, opacity: b * 0.92, textShadow: shadow }}>
                  {[sc.subtitle, sc.showName && photo.name ? `Shared by ${photo.name}` : ""].filter(Boolean).join(" · ")}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    );
  }
  const scene = sc as RecapPhotosScene;
  const per = Math.max(0.4, scene.perPhoto);
  let body: React.ReactNode;
  if (scene.style === "slideshow") {
    const motions: RecapMotion[] = ["zoom-in", "pan", "zoom-out"];
    const first = Math.max(0, Math.floor((local - PHOTO_FADE) / per));
    const items: React.ReactNode[] = [];
    for (let j = first; j < s.photos.length && j * per <= local; j++) {
      const L = local - j * per;
      if (L >= per + PHOTO_FADE) continue;
      const op = j === 0 ? 1 : clamp01(L / PHOTO_FADE);
      items.push(
        <div key={j} style={{ ...fill, opacity: op }}>
          <PhotoFrame photo={s.photos[j]} p={L / (per + PHOTO_FADE)} motion={motions[j % motions.length]} data={data} />
          {scene.captions && <Caption photo={s.photos[j]} a={easeOut((L - 0.5) / 0.7)} />}
        </div>,
      );
    }
    body = <div style={{ ...fill, background: "#000" }}>{items}</div>;
  } else if (scene.style === "collage") {
    body = <Collage s={s} scene={scene} local={local} per={per} aspect={aspect} data={data} />;
  } else {
    body = <Mosaic s={s} local={local} aspect={aspect} data={data} />;
  }
  let titleOpacity = 0;
  if (scene.title) {
    if (scene.style === "mosaic") titleOpacity = easeOut((local - s.dur * 0.55) / 1.2);
    else titleOpacity = Math.min(easeOut(local / 0.6), 1 - easeInOut((local - 2.2) / 0.6));
  }
  return (
    <div style={fill}>
      {body}
      {titleOpacity > 0 && (
        <div style={{ ...fill, display: "flex", alignItems: "center", justifyContent: "center", background: `rgba(0,0,0,${0.45 * titleOpacity})`, padding: "0 8cqw" }}>
          <div style={{ fontFamily: font, color, fontSize: "min(11cqh, 10cqw)", lineHeight: 1.05, textAlign: "center", opacity: titleOpacity, transform: `scale(${1.04 - 0.04 * titleOpacity})`, textShadow: shadow }}>{scene.title}</div>
        </div>
      )}
    </div>
  );
}

/** A photo filling the frame: the whole photo, over a soft blurred copy of itself, moving gently. */
function PhotoFrame({ photo, p, motion, data }: { photo: RecapPhoto; p: number; motion: RecapMotion; data: RecapData }) {
  return <ImageFrame src={imgUrl("view", photo.hash)} blurSrc={imgUrl("thumb", photo.hash)} p={p} motion={motion} fit="contain" backdrop={hasBackground(data) ? <RecapBackground data={data} /> : null} />;
}

const motionTransform = (motion: RecapMotion, p: number) => {
  const k = easeInOut(clamp01(p));
  return motion === "zoom-in" ? `scale(${1 + 0.09 * k})` : motion === "zoom-out" ? `scale(${1.09 - 0.09 * k})` : motion === "pan" ? `scale(1.08) translateX(${(0.5 - k) * 4}%)` : "none";
};

/** An image filling the frame, moving gently: the whole image over a backdrop (a blurred copy by default), or covering it. */
function ImageFrame({ src, blurSrc, p, motion, fit, backdrop }: { src: string; blurSrc: string; p: number; motion: RecapMotion; fit: "contain" | "cover"; backdrop: React.ReactNode }) {
  return (
    <div style={{ ...fill, overflow: "hidden", background: "#000" }}>
      {fit === "contain" &&
        (backdrop ?? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={blurSrc} alt="" style={{ ...fill, objectFit: "cover", filter: "blur(3cqh) brightness(.45)", transform: "scale(1.15)" }} />
        ))}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" style={{ ...fill, objectFit: fit, transform: motionTransform(motion, p), filter: fit === "contain" ? "drop-shadow(0 1cqh 3cqh rgba(0,0,0,.5))" : undefined }} />
    </div>
  );
}

const hasBackground = (data: RecapData) => !!(data.recap.backgroundAssetId && data.assets[data.recap.backgroundAssetId]);

/** The recap's shared background: its image (darkened a little) over its color, the same in every scene. */
function RecapBackground({ data, color }: { data: RecapData; color?: string }) {
  const src = data.recap.backgroundAssetId ? data.assets[data.recap.backgroundAssetId] : null;
  return (
    <div style={{ ...fill, background: src ? data.recap.background : (color ?? data.recap.background) }}>
      {src && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" style={{ ...fill, objectFit: "cover" }} />
          <div style={{ ...fill, background: `rgba(0,0,0,${data.recap.backgroundDim})` }} />
        </>
      )}
    </div>
  );
}

function Caption({ photo, a }: { photo: RecapPhoto; a: number }) {
  if (!photo.name && !photo.caption) return null;
  return (
    <div style={{ position: "absolute", left: "5cqw", right: "5cqw", bottom: "5cqh", display: "flex", flexDirection: "column", gap: "0.6cqh", color: "#fff", fontFamily: sans, opacity: a, transform: `translateY(${(1 - a) * 1.5}cqh)`, textShadow: shadow }}>
      {photo.caption && <div style={{ fontSize: "min(3.4cqh, 4.2cqw)", fontWeight: 500, lineHeight: 1.25, maxWidth: "70cqw" }}>{photo.caption}</div>}
      {photo.name && <div style={{ fontSize: "min(2.6cqh, 3.4cqw)", fontWeight: 600, opacity: 0.85 }}>— {photo.name}</div>}
    </div>
  );
}

/** Photos drop onto a table one by one, a few per page; a full table holds, then clears. */
function Collage({ s, scene, local, per, aspect, data }: { s: TimedScene; scene: RecapPhotosScene; local: number; per: number; aspect: number; data: RecapData }) {
  const pages = useMemo(() => collagePages(s.photos.length), [s.photos.length]);
  let start = 0;
  let first = 0;
  let page = 0;
  for (; page < pages.length; page++) {
    const len = pages[page] * per + COLLAGE_HOLD;
    if (local < start + len || page === pages.length - 1) break;
    start += len;
    first += pages[page];
  }
  const count = pages[page] ?? 0;
  const L = local - start;
  const len = count * per + COLLAGE_HOLD;
  const last = page === pages.length - 1;
  const out = last ? 0 : easeInOut((L - (len - 0.6)) / 0.6);
  const slots = useMemo(() => collageSlots(count, aspect, hashString(`${scene.id}:${page}`)), [count, aspect, scene.id, page]);
  return (
    <div style={fill}>
      <RecapBackground data={data} />
      <div style={{ ...fill, opacity: 1 - out }}>
        {slots.map((slot, k) => {
          const photo = s.photos[first + k];
          if (!photo) return null;
          const a = easeOut((L - k * per) / 0.55);
          if (a <= 0) return null;
          const r = photo.w / Math.max(1, photo.h);
          const capH = scene.captions && (photo.name || photo.caption) ? 4.2 : 1.4;
          return (
            <div
              key={photo.id + k}
              style={{
                position: "absolute",
                left: `${slot.x}%`,
                top: `${slot.y}%`,
                transform: `translate(-50%, -50%) translateY(${(1 - a) * -4}cqh) rotate(${slot.rot * (0.55 + 0.45 * a)}deg) scale(${1.28 - 0.28 * a})`,
                opacity: a,
                background: "#fff",
                padding: `1.1cqh 1.1cqh ${capH}cqh`,
                boxShadow: "0 1.2cqh 4cqh rgba(0,0,0,.45)",
                borderRadius: "0.3cqh",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imgUrl("view", photo.hash)}
                alt=""
                style={{ display: "block", height: `min(${slot.h}cqh, calc(${slot.w}cqw / ${r.toFixed(4)}))`, width: "auto", aspectRatio: `${photo.w} / ${photo.h}`, objectFit: "cover" }}
              />
              {capH > 2 && (
                <div style={{ position: "absolute", left: "1.4cqh", right: "1.4cqh", bottom: "0.9cqh", fontFamily: sans, color: "#18181b", fontSize: "1.9cqh", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {photo.name}
                  {photo.caption ? <span style={{ fontWeight: 400, opacity: 0.75 }}> · {photo.caption}</span> : null}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Where each photo lands on a collage page: a loose jittered grid, each card a little tilted. */
export function collageSlots(count: number, aspect: number, seed: number) {
  const r = rng(seed);
  const vertical = aspect < 1;
  // a tall screen stacks the prints in one or two columns, a wide one in one or two rows
  const cols = vertical ? (count <= 3 ? 1 : 2) : Math.ceil(count / (count <= 3 ? 1 : 2));
  const rows = Math.max(1, Math.ceil(count / Math.max(1, cols)));
  const out: { x: number; y: number; rot: number; h: number; w: number }[] = [];
  const h = rows === 1 ? 62 : vertical ? 88 / rows : 40;
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const inRow = row === rows - 1 ? count - cols * (rows - 1) : cols;
    const col = i % cols;
    const w = (92 / inRow) * (vertical ? 0.95 : 1.15);
    // keep a typical (4:3) print inside the screen, tilt included
    const halfW = Math.min(w, ((h * 4) / 3) / aspect) / 2 + 2.5;
    const halfH = h / 2 + 4;
    const x = 8 + ((col + 0.5) / inRow) * 84 + (r() - 0.5) * (40 / inRow);
    const y = rows === 1 ? 50 + (r() - 0.5) * 10 : 12 + ((row + 0.5) / rows) * 76 + (r() - 0.5) * (22 / rows);
    out.push({
      x: Math.min(100 - halfW, Math.max(halfW, x)),
      y: Math.min(100 - halfH, Math.max(halfH, y)),
      rot: (r() - 0.5) * 14,
      h,
      w,
    });
  }
  return out;
}

/** Every photo of the scene in one big grid, popping in, while the camera pulls back. */
function Mosaic({ s, local, aspect, data }: { s: TimedScene; local: number; aspect: number; data: RecapData }) {
  const n = s.photos.length;
  const { cols, rows, order } = useMemo(() => {
    const cols = Math.max(1, Math.ceil(Math.sqrt(n * aspect)));
    const rows = Math.max(1, Math.ceil(n / cols));
    const r = rng(hashString(s.scene.id));
    const order = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const at = new Array<number>(n);
    order.forEach((tile, k) => (at[tile] = k / Math.max(1, n)));
    return { cols, rows, order: at };
  }, [n, aspect, s.scene.id]);
  const fillIn = s.dur * 0.55;
  const zoom = 1.3 - 0.3 * easeInOut(local / s.dur);
  return (
    <div style={{ ...fill, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <RecapBackground data={data} />
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${cols}, 1fr)`,
          gridTemplateRows: `repeat(${rows}, 1fr)`,
          gap: "0.3cqh",
          width: `min(100cqw, calc(100cqh * ${cols} / ${rows}))`,
          height: `min(100cqh, calc(100cqw * ${rows} / ${cols}))`,
          transform: `scale(${zoom})`,
        }}
      >
        {s.photos.map((p, i) => {
          const a = easeOut((local - order[i] * fillIn) / 0.5);
          return (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={p.id} src={imgUrl("thumb", p.hash)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", opacity: a, transform: `scale(${0.6 + 0.4 * a})`, minWidth: 0, minHeight: 0 }} />
          );
        })}
      </div>
    </div>
  );
}
