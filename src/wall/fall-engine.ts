import { DEFAULT_FLOW_VARS, DEFAULT_SLIDERS, FALLING_PHOTOS, makeRng, resolveNumber, type FlowLayout, type Value } from "@/wallmotion";
import type { Rng } from "@/wallmotion/expr";
import type { Reservation } from "./engine";
import { imgUrl, type EngineView, type WallPhoto } from "./types";

/** A rectangle in px, relative to the engine's root. */
export type Box = { x: number; y: number; w: number; h: number };

/** Where a lane sits across the flow (px), its speed, and its photos. */
type Lane = { c: number; v: number; index: number; cards: Card[] };

type Card = {
  el: HTMLDivElement;
  img: HTMLImageElement;
  lane: Lane;
  photoId: string | null;
  w: number;
  h: number;
  /** center along the flow, px from the edge photos enter at, before any push */
  a: number;
  /** offset across the flow */
  jc: number;
  sway: number;
  size: number;
  rot: number;
  phase: number;
  ox: number;
  oy: number;
  /** a new photo is gliding in to take this card's place */
  claimed: boolean;
};

type Phase = "booked" | "appear" | "grow" | "hold" | "shrink";

type Spot = {
  photoId: string;
  el: HTMLDivElement;
  img: HTMLImageElement;
  /** size at scale 1 */
  w: number;
  h: number;
  x: number;
  y: number;
  scale: number;
  rot: number;
  /** size on screen right now */
  dw: number;
  dh: number;
  /** grown size */
  k: number;
  /** where it is allowed to grow (kept clear of other new photos, the QR and safe zones) */
  big: Box;
  phase: Phase;
  t0: number;
  hold: number;
  times: { appear: number; grow: number; shrink: number };
  push: number;
  ease: (t: number) => number;
  /** shrink: where it starts, how far along it is (eased) */
  from?: { x: number; y: number; w: number; h: number; rot: number };
  e: number;
  /** the card it shrinks into, that card's size before and after, and how far it was pushed aside */
  join: Card | null;
  to?: { w: number; h: number };
  joinFrom?: { w: number; h: number; ox: number; oy: number };
  /** cards in the join card's lane moved out of the way when that card takes the new photo's shape */
  shifts: { card: Card; by: number }[];
  cap: HTMLDivElement | null;
};

export type FlowOptions = {
  mode: "live" | "render";
  seed?: number;
  onShown?: (photoId: string) => void;
};

/** The variables a layout's values can read: wall sliders, falling sliders, effect params. */
export type FlowConfig = { layout: FlowLayout; vars: Record<string, number>; caption: boolean };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const overlaps = (a: Box, b: Box, pad = 0) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;

const EASES: Record<string, (t: number) => number> = {
  linear: (t) => t,
  easeInSine: (t) => 1 - Math.cos((t * Math.PI) / 2),
  easeOutSine: (t) => Math.sin((t * Math.PI) / 2),
  easeInOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  easeInCubic: (t) => t * t * t,
  easeOutCubic: (t) => 1 - Math.pow(1 - t, 3),
  easeInOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  easeInBack: (t) => 2.70158 * t * t * t - 1.70158 * t * t,
  easeOutBack: (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2),
  spring: (t) => 1 - Math.exp(-6 * t) * Math.cos(10 * t) * (1 - t),
};
const easeFn = (name: string | undefined) => EASES[name ?? ""] ?? bezierEase(name) ?? EASES.easeInOutCubic;

/**
 * The flowing wall: no grid. Photos move in loose lanes (columns when falling or rising, rows
 * when drifting sideways), each lane at its own speed with a little sway and tilt. A photo
 * leaving the wall comes back in at the other end as the next photo in the rotation, so nothing
 * swaps in place. A guest photo making its first appearance fades in, grows big while the
 * others are pushed out of its way, holds, then shrinks into the nearest photo's place.
 *
 * What it does is set by a layout effect (wallmotion "layout": { "type": "flow" }), the built-in
 * one being Falling photos. Driven entirely from tick(now), so the same code plays live and
 * renders the video frame by frame.
 */
export class FallEngine implements EngineView {
  private root: HTMLElement;
  private layer: HTMLDivElement;
  private rng: Rng;
  private flow: FlowConfig = { layout: FALLING_PHOTOS.layout!, vars: { ...DEFAULT_SLIDERS, ...DEFAULT_FLOW_VARS }, caption: true };
  private maxAtOnce = 3;
  private cols = 6;
  private rows = 5;
  private gapPct = 0;
  private radiusPct = 0;
  private W = 0;
  private H = 0;
  private base = 0;
  private lanes: Lane[] = [];
  private cards: Card[] = [];
  private spots: Spot[] = [];
  private obstacles: Box[] = [];
  private safe: Box[] = [];
  private avoid: Box[] = [];
  private photos = new Map<string, WallPhoto>();
  private ready = new Set<string>();
  private order: string[] = [];
  private next = 0;
  private known = new Set<string>();
  private debuted = new Set<string>();
  /** guest photos waiting for their big first appearance */
  private priority: string[] = [];
  private orderMode: "filename" | "random" | "guests-first" = "filename";
  private last: number | null = null;
  private time = 0;
  private ro: ResizeObserver | null = null;
  private flowKey = "";
  swaps = 0;

  constructor(
    root: HTMLElement,
    private opts: FlowOptions,
  ) {
    this.root = root;
    this.rng = makeRng(opts.seed);
    this.layer = document.createElement("div");
    this.layer.className = "lpw-fall";
    root.append(this.layer);
    if (typeof ResizeObserver !== "undefined") {
      this.ro = new ResizeObserver(() => this.layout());
      this.ro.observe(root);
    }
  }

  // ---------- configuration ----------

  /** The layout to play. A change of direction or spacing rebuilds the lanes; anything else applies as photos come round. */
  setFlow(cfg: FlowConfig) {
    this.flow = cfg;
    this.maxAtOnce = Math.round(clamp(this.num(cfg.layout.newPhoto?.maxAtOnce, 3), 1, 8));
    const key = JSON.stringify([cfg.layout.direction, cfg.layout.gap, cfg.layout.size, cfg.layout.speed]);
    if (key !== this.flowKey) {
      const first = this.flowKey === "";
      this.flowKey = key;
      if (!first) this.build();
    }
  }

  setLook(gapPctOfHeight: number, radiusPctOfCell: number) {
    this.gapPct = gapPctOfHeight;
    this.radiusPct = radiusPctOfCell;
    this.applyRadius();
  }

  /** Lanes: the wall's columns when photos move up or down, its rows when they move sideways. */
  setGrid(cols: number, rows: number) {
    cols = Math.max(1, Math.min(24, Math.round(cols)));
    rows = Math.max(1, Math.min(16, Math.round(rows)));
    if (cols === this.cols && rows === this.rows && this.cards.length) return;
    this.cols = cols;
    this.rows = rows;
    this.build();
  }

  /** Protected layers: photos bend around them and new photos never cover them. */
  setObstacles(boxes: Box[]) {
    this.obstacles = boxes;
  }

  /** Text, image and QR layers: a new photo grows somewhere else so it isn't hidden behind them (other photos still pass under). */
  setAvoid(boxes: Box[]) {
    this.avoid = boxes;
  }

  /** Safe zones: a guest photo's first appearance stays out of them. */
  setSafe(boxes: Box[]) {
    this.safe = boxes;
  }

  setPhotos(list: WallPhoto[], order: "filename" | "random" | "guests-first") {
    const first = this.known.size === 0;
    this.photos = new Map(list.map((p) => [p.id, p]));
    this.orderMode = order;
    for (const p of list) {
      if (p.shown) this.debuted.add(p.id);
      // a guest photo nobody has seen yet gets its big first appearance, including ones approved while the wall was off
      if (!this.known.has(p.id) && p.source === "guest" && !p.shown && !this.priority.includes(p.id)) {
        if (first) this.priority.unshift(p.id);
        else this.priority.push(p.id);
      }
      this.known.add(p.id);
    }
    this.priority = this.priority.filter((id) => this.photos.has(id));
    this.order = this.buildOrder(list);
    // photos taken off the wall disappear from their card right away
    for (const c of this.cards) if (c.photoId && !this.photos.has(c.photoId)) this.assign(c, null);
    for (const s of [...this.spots]) if (!this.photos.has(s.photoId)) this.dropSpot(s);
    if (!this.cards.length) this.build();
    else this.fillEmpty();
  }

  markReady(id: string) {
    this.ready.add(id);
    this.fillEmpty();
  }

  isReady(id: string) {
    return this.ready.has(id);
  }

  // ---------- fast lane ----------

  /** Book a spot for a new guest photo to appear in about `lead` seconds. */
  reserve(photoId: string, lead: number, hold: number, now: number): Reservation | null {
    if (!this.ready.has(photoId) || this.spots.some((s) => s.photoId === photoId)) return null;
    if (this.spots.length >= this.maxAtOnce) return null;
    const s = this.makeSpot(photoId, now + Math.max(0.5, lead), hold);
    if (!s) return null;
    this.priority = this.priority.filter((id) => id !== photoId);
    // where it lands, as a cell of the wall's grid, for the guest's mini map
    return {
      col: clamp(Math.floor((s.x / Math.max(1, this.W)) * this.cols), 0, this.cols - 1),
      row: clamp(Math.floor((s.y / Math.max(1, this.H)) * this.rows), 0, this.rows - 1),
      cols: this.cols,
      rows: this.rows,
      showAt: s.t0 + s.times.appear,
      hold: s.hold,
    };
  }

  // ---------- stats ----------

  activity() {
    const v = this.lanes.reduce((n, l) => n + l.v, 0) / Math.max(1, this.lanes.length);
    // a photo loops round about every (photo length / speed) seconds in each lane
    const perLane = (this.base * 0.12 * v) / Math.max(1, this.base * 0.8);
    return {
      changing: this.spots.length,
      limit: this.maxAtOnce,
      cells: this.cards.length,
      priority: this.priority.length,
      every: perLane > 0 ? 1 / (perLane * Math.max(1, this.lanes.length)) : 0,
      maxChanging: 0,
    };
  }

  upNext(n: number): string[] {
    const shown = new Set(this.shownIds());
    const out = this.priority.filter((id) => !shown.has(id)).slice(0, n);
    for (let k = 0; k < this.order.length && out.length < n; k++) {
      const id = this.order[(this.next + k) % this.order.length];
      if (!shown.has(id) && !out.includes(id)) out.push(id);
    }
    return out;
  }

  /** What each lane shows, in order, as a grid for the stats window (one column per lane). */
  cellIds(): (string | null)[] {
    const visible = this.visibleByLane();
    const rows = Math.max(1, ...visible.map((v) => v.length));
    const out: (string | null)[] = [];
    for (let r = 0; r < rows; r++) for (const v of visible) out.push(v[r]?.photoId ?? null);
    return out;
  }

  grid() {
    return { cols: this.lanes.length || this.cols, rows: Math.max(1, ...this.visibleByLane().map((v) => v.length)) };
  }

  blockedCells(): number[] {
    return [];
  }
  rosterOnlyCells(): number[] {
    return [];
  }
  safeCells(): number[] {
    return [];
  }

  private visibleByLane() {
    return this.lanes.map((l) => l.cards.filter((c) => c.a + this.ext(c) / 2 > 0 && c.a - this.ext(c) / 2 < this.alongLen()).sort((a, b) => a.a - b.a));
  }

  private shownIds(): string[] {
    const ids = this.cards.map((c) => c.photoId).filter((x): x is string => !!x);
    for (const s of this.spots) ids.push(s.photoId);
    return ids;
  }

  // ---------- main loop ----------

  tick(now: number) {
    const dt = this.last === null ? 0 : clamp(now - this.last, 0, 0.1);
    this.last = now;
    this.time += dt;
    if (!this.W || !this.H) this.layout();
    if (!this.W || !this.H) return;

    this.startWaiting(now);

    const step = this.base * 0.12 * dt;
    const follow = 1 - Math.pow(0.002, dt);
    const len = this.alongLen();
    for (const lane of this.lanes) {
      for (const c of lane.cards) c.a += step * lane.v;
      // a photo fully past the far edge loops back in behind the last one with the next photo
      for (const c of lane.cards) {
        if (c.claimed || c.a - this.ext(c) / 2 <= len + this.base * 0.1) continue;
        const back = Math.min(...lane.cards.filter((o) => o !== c).map((o) => o.a - this.ext(o) / 2));
        // let go of its photo first, so a wall with few photos can show that same photo again here
        c.photoId = null;
        this.assign(c, this.take());
        this.dressCard(c);
        c.a = back - this.gap() - this.ext(c) / 2;
        c.ox = 0;
        c.oy = 0;
        this.swaps++;
      }
      for (const c of lane.cards) {
        const { x: bx, y: by } = this.screen(c);
        let tx = 0;
        let ty = 0;
        const push = (cx: number, cy: number, hw: number, hh: number, strength: number) => {
          const ax = hw + c.w * 0.45;
          const ay = hh + c.h * 0.45;
          const dx = bx - cx;
          const dy = by - cy;
          const d = Math.hypot(dx / ax, dy / ay);
          if (d >= 1 || strength <= 0) return;
          if (d < 0.05) {
            tx += (c.phase > Math.PI ? 1 : -1) * ax * strength;
            return;
          }
          tx += (dx / d - dx) * strength;
          ty += (dy / d - dy) * strength;
        };
        const joining = this.spots.find((s) => s.join === c);
        for (const s of this.spots) {
          if (s.phase === "booked" || s === joining) continue;
          if (s.phase === "shrink" && s.from) {
            // while it shrinks away, the room it made closes up where it was, so it glides over the others
            // on its way to its card instead of shoving them, and neighbours drift back rather than snap back
            const k = 1 - s.e;
            push(s.from.x, s.from.y, (s.from.w / 2 + this.base * 0.08) * k, (s.from.h / 2 + this.base * 0.08) * k, s.push * k);
          } else push(s.x, s.y, s.dw / 2 + this.base * 0.08, s.dh / 2 + this.base * 0.08, s.push);
        }
        for (const o of this.obstacles) push(o.x + o.w / 2, o.y + o.h / 2, o.w / 2 + this.base * 0.06, o.h / 2 + this.base * 0.06, 1);
        if (joining?.joinFrom) {
          // the card the photo lands on eases back into its lane in step with the shrink, instead of darting back
          c.ox = joining.joinFrom.ox * (1 - joining.e) + tx * joining.e;
          c.oy = joining.joinFrom.oy * (1 - joining.e) + ty * joining.e;
        } else {
          c.ox += (tx - c.ox) * follow;
          c.oy += (ty - c.oy) * follow;
        }
        c.el.style.transform = `translate3d(${bx + c.ox - c.w / 2}px,${by + c.oy - c.h / 2}px,0) rotate(${c.rot}deg)`;
      }
    }
    // after the lanes moved, so a shrinking photo lines up with where its card is this frame
    for (const s of [...this.spots]) this.stepSpot(s, now);
  }

  destroy() {
    this.ro?.disconnect();
    this.layer.remove();
    this.cards = [];
    this.lanes = [];
    this.spots = [];
  }

  // ---------- geometry ----------

  private vertical() {
    const d = this.flow.layout.direction ?? "down";
    return d === "down" || d === "up";
  }
  private alongLen() {
    return this.vertical() ? this.H : this.W;
  }
  private crossLen() {
    return this.vertical() ? this.W : this.H;
  }
  /** A card's length along the flow. */
  private ext(c: { w: number; h: number }) {
    return this.vertical() ? c.h : c.w;
  }
  /** Where a card sits on screen, before any push. */
  private screen(c: Card) {
    const cross = c.lane.c + c.jc + Math.sin(this.time * 0.6 + c.phase) * this.base * c.sway;
    switch (this.flow.layout.direction ?? "down") {
      case "up":
        return { x: cross, y: this.H - c.a };
      case "right":
        return { x: c.a, y: cross };
      case "left":
        return { x: this.W - c.a, y: cross };
      default:
        return { x: cross, y: c.a };
    }
  }

  /** A layout value, worked out with the wall's variables (and lane variables, if given). Falls back on bad input. */
  private num(v: Value | undefined, fallback: number, extra?: Record<string, number>) {
    if (v === undefined) return fallback;
    try {
      const n = resolveNumber(v, { vars: extra ? { ...this.flow.vars, ...extra } : this.flow.vars, rng: this.rng, varyFactor: 1 });
      return Number.isFinite(n) ? n : fallback;
    } catch {
      return fallback;
    }
  }

  // ---------- new photos ----------

  private startWaiting(now: number) {
    if (!this.priority.length || this.spots.length >= this.maxAtOnce) return;
    const i = this.priority.findIndex((id) => this.ready.has(id));
    if (i < 0) return;
    const id = this.priority[i];
    if (this.makeSpot(id, now, 0)) this.priority.splice(i, 1);
  }

  private makeSpot(photoId: string, at: number, minHold: number): Spot | null {
    const p = this.photos.get(photoId);
    if (!p) return null;
    const np = this.flow.layout.newPhoto ?? {};
    const { w, h } = this.cardSize(p, 1);
    let k = clamp(this.num(np.grow, 3), 1, 6);
    let place: { x: number; y: number; big: Box } | null = null;
    while (k >= 1 && !(place = this.findPlace(w, h, k))) k -= 0.25;
    if (!place) return null;
    const el = document.createElement("div");
    el.className = "lpw-fall-card lpw-fall-spot";
    const img = document.createElement("img");
    img.className = "lpw-fall-img";
    img.alt = "";
    img.decoding = "async";
    img.draggable = false;
    img.src = imgUrl("view", p.hash);
    el.append(img);
    let cap: HTMLDivElement | null = null;
    if ((np.caption ?? this.flow.caption) && (p.name || p.caption)) {
      cap = document.createElement("div");
      cap.className = "lpw-fall-cap";
      if (p.name) {
        const b = document.createElement("b");
        b.textContent = p.name;
        cap.append(b);
      }
      if (p.caption) {
        const sp = document.createElement("span");
        sp.textContent = p.caption;
        cap.append(sp);
      }
      el.append(cap);
    }
    el.style.opacity = "0";
    el.style.borderRadius = this.radiusCss();
    this.layer.append(el);
    const s: Spot = {
      photoId,
      el,
      w,
      h,
      img,
      x: place.x,
      y: place.y,
      dw: w,
      dh: h,
      scale: 0.9,
      rot: 0,
      k,
      big: place.big,
      phase: "booked",
      t0: at,
      hold: Math.max(minHold, clamp(this.num(np.hold, 6), 0.5, 60)),
      times: {
        appear: clamp(this.num(np.appear, 0.45), 0, 5),
        grow: clamp(this.num(np.growTime, 1.1), 0, 5),
        shrink: clamp(this.num(np.shrinkTime, 1.1), 0, 5),
      },
      push: clamp(this.num(np.push, 1), 0, 3),
      ease: easeFn(np.ease),
      e: 0,
      join: null,
      shifts: [],
      cap,
    };
    this.spots.push(s);
    this.place(s);
    return s;
  }

  private findPlace(w: number, h: number, k: number) {
    const bw = w * k;
    const bh = h * k;
    const m = this.base * 0.15;
    if (bw > this.W - 2 * m || bh > this.H - 2 * m) return null;
    for (let i = 0; i < 300; i++) {
      const x = bw / 2 + m + this.rng() * (this.W - bw - 2 * m);
      const y = bh / 2 + m + this.rng() * (this.H - bh - 2 * m);
      const big = { x: x - bw / 2, y: y - bh / 2, w: bw, h: bh };
      if (this.obstacles.some((o) => overlaps(big, o, m))) continue;
      if (this.safe.some((z) => overlaps(big, z))) continue;
      if (this.avoid.some((z) => overlaps(big, z, m))) continue;
      if (this.spots.some((s) => overlaps(big, s.big, this.base * 0.3))) continue;
      return { x, y, big };
    }
    return null;
  }

  private stepSpot(s: Spot, now: number): void {
    const t = now - s.t0;
    const progress = (d: number) => (d <= 0 ? 1 : clamp(t / d, 0, 1));
    if (s.phase === "booked") {
      if (t < 0) return;
      s.phase = "appear";
      s.t0 = now;
      this.debuted.add(s.photoId);
      this.swaps++;
      this.opts.onShown?.(s.photoId);
      return this.stepSpot(s, now);
    }
    if (s.phase === "appear") {
      const p = progress(s.times.appear);
      s.scale = 0.9 + 0.1 * EASES.easeOutCubic(p);
      s.el.style.opacity = String(p);
      if (p >= 1) this.nextPhase(s, "grow", now);
    } else if (s.phase === "grow") {
      const p = progress(s.times.grow);
      s.scale = 1 + (s.k - 1) * s.ease(p);
      if (p >= 1) this.nextPhase(s, "hold", now);
    } else if (s.phase === "hold") {
      if (s.cap) s.cap.style.opacity = String(clamp(Math.min(t / 0.4, (s.hold - t) / 0.3), 0, 1));
      if (t >= s.hold) {
        this.nextPhase(s, "shrink", now);
        this.startShrink(s);
      }
    } else if (s.phase === "shrink") {
      const p = progress(s.times.shrink);
      const e = s.ease(p);
      const de = e - s.e;
      s.e = e;
      const c = s.join;
      const from = s.from!;
      if (c && s.to && s.joinFrom) {
        // the card takes the new photo's shape as the photo comes down onto it, so nothing snaps at the end
        c.w = s.joinFrom.w + (s.to.w - s.joinFrom.w) * e;
        c.h = s.joinFrom.h + (s.to.h - s.joinFrom.h) * e;
        c.el.style.width = `${c.w}px`;
        c.el.style.height = `${c.h}px`;
        for (const sh of s.shifts) sh.card.a += sh.by * de;
        // the photo the card showed fades away under the new one, instead of vanishing in one frame
        if (c.photoId) c.el.style.opacity = String(1 - e);
        const pos = this.screen(c);
        s.x = from.x + (pos.x + c.ox - from.x) * e;
        s.y = from.y + (pos.y + c.oy - from.y) * e;
        s.dw = from.w + (s.to.w - from.w) * e;
        s.dh = from.h + (s.to.h - from.h) * e;
        s.rot = from.rot + (c.rot - from.rot) * e;
        // its shadow settles to a falling photo's, so there's no pop when it hands over
        s.el.style.boxShadow = `0 ${1 - 0.4 * e}cqh ${3 - 1.2 * e}cqh rgba(0,0,0,.5)`;
      } else {
        s.dw = from.w + (s.w - from.w) * e;
        s.dh = from.h + (s.h - from.h) * e;
        s.el.style.opacity = String(1 - e);
      }
      if (p >= 1) {
        if (c) this.handOver(s, c);
        this.dropSpot(s);
        return;
      }
    }
    this.place(s);
  }

  /** Pick the card to shrink into, and get ready to reshape it to the new photo. */
  private startShrink(s: Spot) {
    s.from = { x: s.x, y: s.y, w: s.dw, h: s.dh, rot: s.rot };
    s.e = 0;
    const c = (s.join = this.nearestCard(s));
    if (!c) return;
    c.claimed = true;
    const to = this.cardSize(this.photos.get(s.photoId), c.size);
    s.to = to;
    s.joinFrom = { w: c.w, h: c.h, ox: c.ox, oy: c.oy };
    // if the new shape is longer than the old one, make room in the lane, half ahead and half behind
    const grow = this.ext(to) - this.ext(c);
    s.shifts = [];
    if (grow > 0) {
      const gap = this.gap();
      const ahead = c.lane.cards.filter((o) => o !== c && o.a > c.a).sort((x, y) => x.a - y.a);
      const behind = c.lane.cards.filter((o) => o !== c && o.a < c.a).sort((x, y) => y.a - x.a);
      const front = ahead[0] ? c.a + this.ext(to) / 2 + gap - (ahead[0].a - this.ext(ahead[0]) / 2) : 0;
      const back = behind[0] ? behind[0].a + this.ext(behind[0]) / 2 + gap - (c.a - this.ext(to) / 2) : 0;
      if (front > 0) for (const o of ahead) s.shifts.push({ card: o, by: front });
      if (back > 0) for (const o of behind) s.shifts.push({ card: o, by: -back });
    }
  }

  /** The new photo becomes the card's photo: its own (already decoded) image moves onto the card, so it can't blink. */
  private handOver(s: Spot, c: Card) {
    const img = s.img;
    img.className = "lpw-fall-img";
    c.img.replaceWith(img);
    c.img = img;
    c.photoId = s.photoId;
    c.w = s.to?.w ?? c.w;
    c.h = s.to?.h ?? c.h;
    c.el.style.width = `${c.w}px`;
    c.el.style.height = `${c.h}px`;
    c.el.style.opacity = "";
    c.el.style.visibility = "";
    c.claimed = false;
    s.join = null;
  }

  private nextPhase(s: Spot, phase: Phase, now: number) {
    s.phase = phase;
    s.t0 = now;
  }

  private place(s: Spot) {
    // size it for real instead of scaling, so the photo stays sharp when big
    if (s.phase !== "shrink") {
      s.dw = s.w * Math.max(0, s.scale);
      s.dh = s.h * Math.max(0, s.scale);
    }
    const w = s.dw;
    const h = s.dh;
    s.el.style.width = `${w}px`;
    s.el.style.height = `${h}px`;
    s.el.style.transform = `translate3d(${s.x - w / 2}px,${s.y - h / 2}px,0) rotate(${s.rot}deg)`;
    if (s.cap) s.cap.style.fontSize = `${Math.max(6, w * 0.045)}px`;
  }

  private dropSpot(s: Spot) {
    const c = s.join;
    if (c) {
      // let go of a card it was shrinking into (the wall was rebuilt, or the photo taken off)
      c.claimed = false;
      c.el.style.opacity = "";
      if (c.photoId) c.el.style.visibility = "";
    }
    s.el.remove();
    this.spots = this.spots.filter((x) => x !== s);
  }

  /**
   * The card the new photo shrinks into and falls on with: the nearest one well inside the wall that isn't taken.
   * An empty card (a gap, on a wall with few photos) counts too, and is preferred a little since no photo
   * leaves the wall for it. Only when no card is well inside does it settle for one anywhere on screen, so the
   * big photo always shrinks back into the fall instead of fading away.
   */
  private nearestCard(s: Spot): Card | null {
    const len = this.alongLen();
    const pick = (ok: (c: Card, e: number) => boolean) => {
      let best: Card | null = null;
      let bd = Infinity;
      for (const c of this.cards) {
        if (c.claimed || this.spots.some((o) => o !== s && o.join === c)) continue;
        const e = this.ext(c);
        if (!ok(c, e)) continue;
        const pos = this.screen(c);
        const d = Math.hypot(pos.x + c.ox - s.x, pos.y + c.oy - s.y) * (c.photoId ? 1 : 0.8);
        if (d < bd) {
          bd = d;
          best = c;
        }
      }
      return best;
    };
    return pick((c, e) => c.a >= e && c.a <= len - e * 1.5) ?? pick((c, e) => c.a > -e / 2 && c.a < len);
  }

  // ---------- rotation ----------

  /**
   * Next photo for a card: the rotation, skipping what's on screen and guest photos still waiting for their debut.
   * A photo is never on two cards at once. With fewer photos than cards, the rest stay empty and show as gaps
   * in the flow, instead of the same face filling the wall.
   */
  private take(): string | null {
    const n = this.order.length;
    if (!n) return null;
    const shown = new Set(this.shownIds());
    const waiting = new Set(this.priority);
    for (let k = 0; k < n; k++) {
      const i = (this.next + k) % n;
      const id = this.order[i];
      if (!this.ready.has(id) || waiting.has(id)) continue;
      if (shown.has(id)) continue;
      this.next = (i + 1) % n;
      if (this.next === 0 && this.orderMode === "random") this.reshuffle();
      return id;
    }
    return null;
  }

  private buildOrder(list: WallPhoto[]): string[] {
    const roster = list.filter((p) => p.source === "roster");
    const guests = list.filter((p) => p.source === "guest").sort((a, b) => a.at - b.at);
    if (this.orderMode === "guests-first") return [...[...guests].reverse(), ...roster].map((p) => p.id);
    if (this.orderMode === "random") {
      const prev = new Map(this.order.map((id, i) => [id, i]));
      return list.map((p) => p.id).sort((a, b) => (prev.get(a) ?? this.rng() * this.order.length) - (prev.get(b) ?? this.rng() * this.order.length));
    }
    return [...roster, ...guests].map((p) => p.id);
  }

  private reshuffle() {
    const next = [...this.order];
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    this.order = next;
  }

  // ---------- layout ----------

  private gap() {
    const share = clamp(this.num(this.flow.layout.gap, 0.12), 0, 1);
    return Math.max(this.base * share, (this.gapPct / 100) * this.H);
  }

  private radiusCss() {
    return this.radiusPct ? `${(this.radiusPct / 100) * this.base * 0.7}px` : `${this.base * 0.03}px`;
  }

  private applyRadius() {
    const r = this.radiusCss();
    for (const c of this.cards) c.el.style.borderRadius = r;
    for (const s of this.spots) s.el.style.borderRadius = r;
  }

  /** A card's size from its photo's shape, so nothing gets cropped hard. */
  private cardSize(p: WallPhoto | undefined, size: number) {
    const aspect = p && p.w && p.h ? clamp(p.w / p.h, 0.66, 1.6) : 4 / 3;
    const area = this.base * this.base * 0.56 * size * size;
    // keep it inside its lane
    const w = this.vertical() ? Math.min(this.base * 0.95, Math.sqrt(area * aspect)) : Math.min(this.base * 0.95 * aspect, Math.sqrt(area * aspect));
    return { w, h: w / aspect };
  }

  /** Give a card fresh per-photo values (size, tilt, sway) from the layout, then size it. */
  private dressCard(c: Card) {
    const lv = { lane: c.lane.index, lanes: this.lanes.length || 1 };
    const l = this.flow.layout;
    c.size = clamp(this.num(l.size, 1, lv), 0.3, 1.5);
    c.rot = clamp(this.num(l.tilt, 0, lv), -45, 45);
    c.sway = clamp(this.num(l.sway, 0.03, lv), 0, 0.5);
    c.jc = (this.rng() * 2 - 1) * this.base * 0.05;
    const { w, h } = this.cardSize(c.photoId ? this.photos.get(c.photoId) : undefined, c.size);
    c.w = w;
    c.h = h;
    c.el.style.width = `${w}px`;
    c.el.style.height = `${h}px`;
  }

  private layout() {
    const W = this.root.clientWidth;
    const H = this.root.clientHeight;
    if (!W || !H || (Math.abs(W - this.W) < 2 && Math.abs(H - this.H) < 2)) return;
    this.W = W;
    this.H = H;
    this.build();
  }

  private build() {
    this.W = this.root.clientWidth || this.W;
    this.H = this.root.clientHeight || this.H;
    for (const s of [...this.spots]) {
      // keep booked and showing new photos: put them back in line to start again
      if (!this.priority.includes(s.photoId)) this.priority.unshift(s.photoId);
      this.dropSpot(s);
    }
    this.layer.replaceChildren();
    this.cards = [];
    this.lanes = [];
    if (!this.W || !this.H) return;
    const n = this.vertical() ? this.cols : this.rows;
    this.base = this.crossLen() / n;
    const len = this.alongLen();
    for (let i = 0; i < n; i++) {
      const lane: Lane = { c: (i + 0.5) * this.base, v: 0, index: i, cards: [] };
      lane.v = clamp(this.num(this.flow.layout.speed, 1, { lane: i, lanes: n }), 0, 10);
      this.lanes.push(lane);
      let a = -this.rng() * this.base;
      while (a < len + this.base * 1.6) {
        const el = document.createElement("div");
        el.className = "lpw-fall-card";
        const img = document.createElement("img");
        img.className = "lpw-fall-img";
        img.alt = "";
        img.decoding = "async";
        img.draggable = false;
        el.append(img);
        this.layer.append(el);
        const c: Card = { el, img, lane, photoId: null, w: 0, h: 0, a: 0, jc: 0, sway: 0, size: 1, rot: 0, phase: this.rng() * Math.PI * 2, ox: 0, oy: 0, claimed: false };
        this.assign(c, null);
        this.dressCard(c);
        c.a = a + this.ext(c) / 2;
        a += this.ext(c) + this.gap();
        lane.cards.push(c);
        this.cards.push(c);
      }
    }
    // hand out the photos after every card exists, so a small set spreads over all the lanes
    this.fillEmpty();
    this.applyRadius();
  }

  private assign(c: Card, id: string | null) {
    c.photoId = id;
    const p = id ? this.photos.get(id) : undefined;
    if (p) {
      c.img.src = imgUrl("view", p.hash);
      c.el.style.visibility = "";
      this.debuted.add(p.id);
      this.opts.onShown?.(p.id);
    } else {
      c.img.removeAttribute("src");
      if (!c.claimed) c.el.style.visibility = "hidden";
    }
  }

  /**
   * Put free photos on empty cards. With fewer photos than cards, the gaps are spread out: each photo goes to
   * the lane with the smallest share of photos, on the empty card furthest from that lane's other photos,
   * instead of filling the first lanes and leaving the last ones empty.
   */
  private fillEmpty() {
    let changed = false;
    for (;;) {
      const c = this.emptiestSpot();
      if (!c) break;
      const id = this.take();
      if (!id) break;
      this.assign(c, id);
      this.dressCard(c);
      changed = true;
    }
    if (changed) for (const l of this.lanes) this.restack(l);
  }

  private emptiestSpot(): Card | null {
    let best: Card | null = null;
    let bestShare = Infinity;
    let bestRoom = -Infinity;
    for (const lane of this.lanes) {
      const open = lane.cards.filter((c) => !c.photoId && !c.claimed);
      if (!open.length) continue;
      const share = lane.cards.filter((c) => c.photoId).length / lane.cards.length;
      if (share > bestShare + 1e-9) continue;
      const filled = lane.cards.filter((c) => c.photoId).map((c) => c.a);
      // a lane's first photo starts at a different height in each lane, so the gaps don't line up in rows
      const pool = filled.length ? open : [[...open].sort((x, y) => x.a - y.a)[Math.floor(((lane.index * 0.618) % 1) * open.length)]];
      for (const c of pool) {
        // distance to the nearest photo in this lane; an empty lane counts every card as wide open
        const room = filled.length ? Math.min(...filled.map((a) => Math.abs(a - c.a))) : Infinity;
        const better = share < bestShare - 1e-9 || room > bestRoom + 1e-6;
        if (better) {
          best = c;
          bestShare = share;
          bestRoom = room;
        }
      }
    }
    return best;
  }

  /** Re-space a lane after its photos changed shape: the one furthest along stays, the rest line up behind it. */
  private restack(lane: Lane) {
    const cs = [...lane.cards].sort((a, b) => b.a - a.a);
    for (let i = 1; i < cs.length; i++) cs[i].a = cs[i - 1].a - this.ext(cs[i - 1]) / 2 - this.gap() - this.ext(cs[i]) / 2;
  }
}

/** A JS version of "cubic-bezier(a,b,c,d)" eases (solved numerically). */
function bezierEase(src: string | undefined): ((t: number) => number) | null {
  const m = src?.match(/^cubic-bezier\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)$/);
  if (!m) return null;
  const [x1, y1, x2, y2] = m.slice(1).map(Number);
  const bez = (t: number, p1: number, p2: number) => 3 * (1 - t) * (1 - t) * t * p1 + 3 * (1 - t) * t * t * p2 + t * t * t;
  return (x: number) => {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (bez(mid, x1, x2) < x) lo = mid;
      else hi = mid;
    }
    return bez((lo + hi) / 2, y1, y2);
  };
}

/** CSS the flowing engine expects (inject once). */
export const FALL_CSS = `
.lpw-fall{position:absolute;inset:0;overflow:hidden;}
.lpw-fall-card{position:absolute;left:0;top:0;overflow:hidden;will-change:transform;transform-origin:center;box-shadow:0 0.6cqh 1.8cqh rgba(0,0,0,.5);backface-visibility:hidden;}
.lpw-fall-card img:not([src]){visibility:hidden;}
.lpw-fall-spot{z-index:5;box-shadow:0 1cqh 3cqh rgba(0,0,0,.5);}
.lpw-fall-img{width:100%;height:100%;object-fit:cover;display:block;user-select:none;-webkit-user-drag:none;}
.lpw-fall-cap{position:absolute;left:0;right:0;bottom:0;display:flex;gap:.5em;align-items:baseline;padding:12% 6% 5%;color:#fff;background:linear-gradient(transparent,rgba(0,0,0,.6));font-family:var(--font-inter),system-ui,sans-serif;white-space:nowrap;overflow:hidden;opacity:0;}
.lpw-fall-cap b{font-weight:700;}
.lpw-fall-cap span{opacity:.85;overflow:hidden;text-overflow:ellipsis;}
`;
