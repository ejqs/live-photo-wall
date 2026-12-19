import type { CountdownLayer } from "@/lib/settings-types";

type Timing = Pick<CountdownLayer, "target" | "endText" | "endMinutes" | "showMinutes" | "mode" | "timerSeconds">;

export const DEFAULT_TIMER_SECONDS = 300;
export const isTimer = (layer: Pick<CountdownLayer, "mode">) => layer.mode === "timer";
export const timerSeconds = (layer: Pick<CountdownLayer, "timerSeconds">) => layer.timerSeconds ?? DEFAULT_TIMER_SECONDS;

/**
 * A timer countdown has no time of its own: it counts to `startedAt` + its length once someone
 * presses Start, and is "unset" until then. A countdown to a time is returned as is.
 */
export function withTimer<T extends Timing>(layer: T, startedAt: string | undefined): T {
  if (!isTimer(layer)) return layer;
  const start = startedAt ? Date.parse(startedAt) : NaN;
  const target = Number.isFinite(start) ? new Date(start + timerSeconds(layer) * 1000).toISOString() : null;
  return { ...layer, target, showMinutes: 0 };
}

export type CountdownState =
  | { phase: "before"; parts: { value: string; unit: string }[] }
  | { phase: "end" }
  | { phase: "gone" }
  /** not on screen yet: it appears `showMinutes` before the target */
  | { phase: "waiting" }
  | { phase: "unset" };

/**
 * What a countdown shows at `now`. Units shrink as time runs out: days drop at the last day,
 * hours drop at the last hour, so the final minutes read as a big "04:59".
 */
export function countdownState(layer: Timing, now: number): CountdownState {
  const target = layer.target ? Date.parse(layer.target) : NaN;
  if (!Number.isFinite(target)) return { phase: "unset" };
  // round up, so "00:01" is on screen for the last second and zero lands exactly on the target
  const left = Math.ceil((target - now) / 1000);
  if (layer.showMinutes && left > layer.showMinutes * 60) return { phase: "waiting" };
  if (left <= 0) {
    if (!layer.endText.trim()) return { phase: "gone" };
    if (layer.endMinutes > 0 && now - target >= layer.endMinutes * 60_000) return { phase: "gone" };
    return { phase: "end" };
  }
  return { phase: "before", parts: partsFor(left) };
}

/** 90 → 1:30, 3700 → 1:01:40, with days in front when there are any */
export function partsFor(left: number) {
  const d = Math.floor(left / 86400);
  const h = Math.floor((left % 86400) / 3600);
  const m = Math.floor((left % 3600) / 60);
  const s = left % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  const parts: { value: string; unit: string }[] = [];
  if (d > 0) parts.push({ value: String(d), unit: d === 1 ? "day" : "days" });
  if (d > 0 || h > 0) parts.push({ value: d > 0 ? pad(h) : String(h), unit: h === 1 ? "hour" : "hours" });
  parts.push({ value: parts.length ? pad(m) : String(m), unit: m === 1 ? "minute" : "minutes" });
  parts.push({ value: pad(s), unit: s === 1 ? "second" : "seconds" });
  return parts;
}

/** "show" / "hide" pressed on the stats screen win over the countdown's own timing; missing = automatic. */
export type CountdownMode = "auto" | "show" | "hide";

/** What the wall draws: null when nothing is on screen. */
export function shownState(
  layer: Timing,
  now: number,
  mode: CountdownMode = "auto",
  /** for a timer countdown: when Start was pressed */
  startedAt?: string,
): Extract<CountdownState, { phase: "before" | "end" }> | null {
  if (mode === "hide") return null;
  const timed = withTimer(layer, startedAt);
  if (mode === "show") {
    const s = countdownState({ ...timed, showMinutes: 0, endMinutes: 0 }, now);
    if (s.phase === "before" || s.phase === "end") return s;
    // a timer that hasn't started waits at its full length, e.g. 5:00
    return { phase: "before", parts: partsFor(isTimer(layer) ? timerSeconds(layer) : 0) };
  }
  const s = countdownState(timed, now);
  return s.phase === "before" || s.phase === "end" ? s : null;
}
