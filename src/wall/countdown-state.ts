import type { CountdownLayer } from "@/lib/settings-types";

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
export function countdownState(layer: Pick<CountdownLayer, "target" | "endText" | "endMinutes" | "showMinutes">, now: number): CountdownState {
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
  return { phase: "before", parts };
}

/** "show" / "hide" pressed on the stats screen win over the countdown's own timing; missing = automatic. */
export type CountdownMode = "auto" | "show" | "hide";

/** What the wall draws: null when nothing is on screen. */
export function shownState(
  layer: Pick<CountdownLayer, "target" | "endText" | "endMinutes" | "showMinutes">,
  now: number,
  mode: CountdownMode = "auto",
): Extract<CountdownState, { phase: "before" | "end" }> | null {
  if (mode === "hide") return null;
  if (mode === "show") {
    const s = countdownState({ ...layer, showMinutes: 0, endMinutes: 0 }, now);
    if (s.phase === "before" || s.phase === "end") return s;
    return { phase: "before", parts: [{ value: "0", unit: "minutes" }, { value: "00", unit: "seconds" }] };
  }
  const s = countdownState(layer, now);
  return s.phase === "before" || s.phase === "end" ? s : null;
}
