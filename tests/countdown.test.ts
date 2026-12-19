import { describe, expect, it } from "vitest";
import { countdownState, shownState, withTimer } from "@/wall/countdown-state";

const target = "2026-12-31T16:00:00.000Z";
const T = Date.parse(target);
const layer = { target, endText: "Happy new year!", endMinutes: 5 };
const show = (now: number) => {
  const s = countdownState(layer, now);
  return s.phase === "before" ? s.parts.map((p) => p.value).join(":") : s.phase;
};

describe("countdownState", () => {
  it("drops days and hours as they run out", () => {
    expect(show(T - (2 * 86400 + 4 * 3600 + 12 * 60 + 9) * 1000)).toBe("2:04:12:09");
    expect(show(T - (4 * 3600 + 5 * 60) * 1000)).toBe("4:05:00");
    expect(show(T - (4 * 60 + 59) * 1000)).toBe("4:59");
    expect(show(T - 9000)).toBe("0:09");
  });
  it("rounds up so zero lands on the target", () => {
    expect(show(T - 200)).toBe("0:01");
    expect(show(T)).toBe("end");
  });
  it("shows the end text for its minutes, then hides", () => {
    expect(show(T + 4 * 60_000)).toBe("end");
    expect(show(T + 5 * 60_000)).toBe("gone");
    expect(countdownState({ ...layer, endMinutes: 0 }, T + 86400_000).phase).toBe("end");
    expect(countdownState({ ...layer, endText: " " }, T).phase).toBe("gone");
  });
  it("names units", () => {
    const s = countdownState(layer, T - (86400 + 3600 + 61) * 1000);
    expect(s.phase === "before" && s.parts.map((p) => p.unit)).toEqual(["day", "hour", "minute", "second"]);
  });
  it("is unset without a time", () => {
    expect(countdownState({ ...layer, target: null }, T).phase).toBe("unset");
  });
});

describe("countdown on cue", () => {
  const cue = { ...layer, showMinutes: 10 };
  it("stays hidden until its minutes before the target", () => {
    expect(countdownState(cue, T - 11 * 60_000).phase).toBe("waiting");
    expect(countdownState(cue, T - 10 * 60_000 - 1000).phase).toBe("waiting");
    expect(countdownState(cue, T - 10 * 60_000).phase).toBe("before");
    expect(countdownState(cue, T).phase).toBe("end");
  });
  it("shows all along without a cue", () => {
    expect(countdownState({ ...layer, showMinutes: 0 }, T - 30 * 86400_000).phase).toBe("before");
  });
});

describe("show / hide by hand", () => {
  const cue = { ...layer, showMinutes: 10 };
  it("hide wins over the timing", () => {
    expect(shownState(cue, T - 60_000, "hide")).toBeNull();
  });
  it("show brings it up early and keeps the end message", () => {
    expect(shownState(cue, T - 3600_000, "show")?.phase).toBe("before");
    expect(shownState(cue, T + 3600_000, "show")?.phase).toBe("end");
    expect(shownState({ ...cue, endText: "" }, T + 1000, "show")).toEqual({ phase: "before", parts: [{ value: "0", unit: "minutes" }, { value: "00", unit: "seconds" }] });
  });
  it("auto follows the timing", () => {
    expect(shownState(cue, T - 3600_000)).toBeNull();
    expect(shownState(cue, T - 60_000)?.phase).toBe("before");
  });
});

describe("timer countdown (a set length, started on cue)", () => {
  const timer = { mode: "timer" as const, target: null, timerSeconds: 300, endText: "Go!", endMinutes: 1 };
  const start = "2026-12-31T15:00:00.000Z";
  const S = Date.parse(start);
  const text = (s: ReturnType<typeof shownState>) => (s === null ? null : s.phase === "before" ? s.parts.map((p) => p.value).join(":") : s.phase);

  it("stays off the wall until it is started", () => {
    expect(shownState(timer, S, "auto")).toBeNull();
    expect(countdownState(withTimer(timer, undefined), S).phase).toBe("unset");
  });
  it("counts its length from the start time", () => {
    expect(text(shownState(timer, S, "auto", start))).toBe("5:00");
    expect(text(shownState(timer, S + 61_000, "auto", start))).toBe("3:59");
    expect(text(shownState(timer, S + 300_000, "auto", start))).toBe("end");
    expect(shownState(timer, S + 360_000, "auto", start)).toBeNull();
  });
  it("defaults to 5 minutes, and Show waits at the full length before Start", () => {
    expect(text(shownState({ ...timer, timerSeconds: undefined }, S, "auto", start))).toBe("5:00");
    expect(text(shownState(timer, S, "show"))).toBe("5:00");
    expect(shownState(timer, S + 10_000, "hide", start)).toBeNull();
  });
  it("ignores the target and show-before settings of a countdown to a time", () => {
    const stale = { ...timer, target: "2020-01-01T00:00:00.000Z", showMinutes: 1 };
    expect(text(shownState(stale, S + 1000, "auto", start))).toBe("4:59");
  });
});
