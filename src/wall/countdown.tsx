"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import type { CountdownLayer } from "@/lib/settings-types";
import { shownState, type CountdownMode } from "./countdown-state";

// The wall PC's clock can be off by minutes. Read the server's clock once (from the Date header of
// a tiny request) and correct by the difference when it's more than a second or two.
let offset = 0;
let synced: Promise<void> | null = null;
export function syncClock() {
  if (synced || typeof window === "undefined") return;
  synced = (async () => {
    try {
      const t0 = Date.now();
      const r = await fetch("/api/version", { cache: "no-store" });
      const t1 = Date.now();
      const server = Date.parse(r.headers.get("date") ?? "");
      if (!Number.isFinite(server) || t1 - t0 > 3000) return;
      // the Date header is truncated to the second, so it's on average half a second behind
      const diff = server + 500 - (t0 + t1) / 2;
      if (Math.abs(diff) > 1500) offset = diff;
    } catch {
      // offline: trust the local clock
    }
  })();
}
export const wallNow = () => Date.now() + offset;
/** ms the server's clock is ahead of this one (0 until synced, or when close enough) */
export const clockOffset = () => offset;

/** The current time, ticking on each whole second. Null on the server and the first client render, so they match. */
function useSecondTick() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    syncClock();
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      const n = wallNow();
      setNow(n);
      t = setTimeout(tick, 1000 - (n % 1000) + 5);
    };
    tick();
    return () => clearTimeout(t);
  }, []);
  return now;
}

const CD_CSS =
  "@keyframes lpw-cd-in{from{opacity:0;transform:translate(var(--lpw-cd-x),-50%) scale(.92)}to{opacity:1;transform:translate(var(--lpw-cd-x),-50%)}}" +
  "@keyframes lpw-cd-out{from{opacity:1;transform:translate(var(--lpw-cd-x),-50%)}to{opacity:0;transform:translate(var(--lpw-cd-x),-50%) scale(.96)}}";

function rgba(hex: string, a: number) {
  const n = parseInt(hex.replace("#", "").slice(0, 6), 16) || 0;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Each digit gets a fixed width so the numbers don't wobble as they change. */
function Digits({ value }: { value: string }) {
  return (
    <>
      {[...value].map((c, i) => (
        <span key={i} style={{ display: "inline-block", width: "1ch", textAlign: "center" }}>
          {c}
        </span>
      ))}
    </>
  );
}

export function Countdown({
  layer,
  fontFamily,
  style,
  onPointerDown,
  editing,
  mode = "auto",
  startedAt,
}: {
  layer: CountdownLayer;
  fontFamily: string;
  style: CSSProperties;
  onPointerDown?: (e: ReactPointerEvent<HTMLElement>) => void;
  /** in the editor: never disappear, so it can still be selected and moved */
  editing?: boolean;
  /** show / hide pressed on the stats screen */
  mode?: CountdownMode;
  /** a timer countdown: when Start was pressed on the stats screen */
  startedAt?: string;
}) {
  const now = useSecondTick();
  // in the editor it's always on screen so it can be placed
  const live = now === null ? null : shownState(layer, now, editing ? "show" : mode, editing ? undefined : startedAt);
  // when it leaves, keep the last frame up while it fades out
  const last = useRef(live);
  const [leaving, setLeaving] = useState<typeof live>(null);
  const visible = live !== null;
  /* eslint-disable react-hooks/set-state-in-effect -- the fade-out must start before the frame where the countdown would vanish */
  useLayoutEffect(() => {
    if (visible) {
      setLeaving(null);
      return;
    }
    if (!last.current) return;
    setLeaving(last.current);
    last.current = null;
    const t = setTimeout(() => setLeaving(null), 900);
    return () => clearTimeout(t);
  }, [visible]);
  /* eslint-enable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (live) last.current = live;
  });
  const state = live ?? leaving;
  if (!state) return null;

  const size = layer.size;
  const shift = layer.align === "left" ? "0%" : layer.align === "right" ? "-100%" : "-50%";
  const items = layer.align === "left" ? "flex-start" : layer.align === "right" ? "flex-end" : "center";
  const textShadow = layer.shadow ? "0 0.04em 0.25em rgba(0,0,0,.55)" : undefined;
  const small: CSSProperties = { fontSize: `${size * 0.22}cqh`, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", opacity: 0.85 };

  return (
    <div
      onPointerDown={onPointerDown}
      data-lpw-cover={layer.protect ? "" : undefined}
      data-lpw-text=""
      data-lpw-countdown=""
      className="absolute flex flex-col"
      style={{
        ...style,
        left: `${layer.x}%`,
        top: `${layer.y}%`,
        transform: `translate(${shift}, -50%)`,
        ["--lpw-cd-x" as string]: shift,
        alignItems: items,
        gap: `${size * 0.08}cqh`,
        fontFamily,
        color: layer.color,
        textShadow,
        lineHeight: 1,
        // ease in when it appears, fade out when it leaves
        animation: editing ? undefined : visible ? "lpw-cd-in 1.2s cubic-bezier(.2,.8,.2,1) both" : "lpw-cd-out .8s ease-in both",
        whiteSpace: "nowrap",
        ...(layer.card
          ? { background: rgba(layer.cardColor, layer.cardOpacity), padding: `${size * 0.3}cqh ${size * 0.5}cqh`, borderRadius: `${size * 0.25}cqh` }
          : null),
      }}
    >
      <style>{CD_CSS}</style>
      {layer.label && state.phase === "before" && <span style={{ ...small, fontSize: `${size * 0.28}cqh` }}>{layer.label}</span>}
      {state.phase === "end" ? (
        <span style={{ fontSize: `${size * 0.8}cqh`, fontWeight: layer.weight, whiteSpace: "pre", textAlign: layer.align }}>{layer.endText}</span>
      ) : layer.style === "units" ? (
        <div className="flex" style={{ gap: `${size * 0.35}cqh` }}>
          {state.parts.map((p) => (
            <div key={p.unit.replace(/s$/, "")} className="flex flex-col items-center" style={{ gap: `${size * 0.1}cqh` }}>
              <span style={{ fontSize: `${size}cqh`, fontWeight: layer.weight }}>
                <Digits value={p.value} />
              </span>
              <span style={small}>{p.unit}</span>
            </div>
          ))}
        </div>
      ) : (
        <span style={{ fontSize: `${size}cqh`, fontWeight: layer.weight }}>
          {state.parts.map((p, i) => (
            <span key={p.unit.replace(/s$/, "")}>
              {i > 0 && (p.unit.startsWith("hour") && state.parts[0].unit.startsWith("day") ? <span style={{ fontSize: "0.5em" }}>d </span> : ":")}
              <Digits value={p.value} />
            </span>
          ))}
        </span>
      )}
    </div>
  );
}
