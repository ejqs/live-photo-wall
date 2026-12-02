import { DEFAULT_FALL, type FallSettings } from "@/lib/settings-types";
import { makeRng } from "@/wallmotion";
import type { Rng } from "@/wallmotion/expr";
import type { Reservation } from "./engine";
import { imgUrl, type EngineView, type WallPhoto } from "./types";

/** A rectangle in px, relative to the engine's root. */
export type Box = { x: number; y: number; w: number; h: number };

type Lane = { x: number; v: number; cards: Card[] };

type Card = {
  el: HTMLDivElement;
  img: HTMLImageElement;
  lane: Lane;
  photoId: string | null;
  w: number;
  h: number;
  /** center y of the card, before any push */
  y: number;
  jx: number;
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
  w: number;
  h: number;
  x: number;
  y: number;
  scale: number;
  rot: number;
  /** grown size */
  k: number;
  /** where it is allowed to grow (kept clear of other new photos, the QR and safe zones) */
  big: Box;
  phase: Phase;
  t0: number;
  hold: number;
  from?: { x: number; y: number; scale: number };
  join: Card | null;
  cap: HTMLDivElement | null;
};

export type FallOptions = {
  mode: "live" | "render";
  seed?: number;
  onShown?: (photoId: string) => void;
};

const T = { appear: 0.45, grow: 1.1, shrink: 1.1 };
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const overlaps = (a: Box, b: Box, pad = 0) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;

/**
 * The falling wall: no grid. Photos drift down in loose columns, each column at its own slow
 * speed with a little sway and tilt. A photo leaving the bottom comes back in at the top as the
 * next photo in the rotation, so nothing swaps in place. A guest photo making its first
 * appearance fades in, grows big while the falling photos are pushed out of its way, holds,
 * then shrinks into the nearest falling photo's place and falls with the rest.
 *
 * Driven entirely from tick(now), so the same code plays live and renders the video frame by frame.
 */
export class FallEngine implements EngineView {
  private root: HTMLElement;
  private layer: HTMLDivElement;
  private rng: Rng;
  private fall: FallSettings = DEFAULT_FALL;
  private cols = 6;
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
  swaps = 0;

  constructor(
    root: HTMLElement,
    private opts: FallOptions,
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

  setFall(f: FallSettings | undefined) {
    const prev = this.fall;
    this.fall = { ...DEFAULT_FALL, ...f };
    if (prev.tilt !== this.fall.tilt) for (const c of this.cards) c.rot = (this.rng() * 2 - 1) * this.fall.tilt;
  }

  setLook(gapPctOfHeight: number, radiusPctOfCell: number) {
    this.gapPct = gapPctOfHeight;
    this.radiusPct = radiusPctOfCell;
    this.applyRadius();
  }

  /** Columns of falling photos (the wall's grid columns). Rows don't apply. */
  setGrid(cols: number) {
    cols = Math.max(1, Math.min(24, Math.round(cols)));
    if (cols === this.cols && this.cards.length) return;
    this.cols = cols;
    this.build();
  }

  /** The QR card and protected layers: falling photos bend around them and new photos never cover them. */
  setObstacles(boxes: Box[]) {
    this.obstacles = boxes;
  }

  /** Text and image layers: a new photo grows somewhere else so it isn't hidden behind them (falling photos still pass under). */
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
    // photos taken off the wall disappear from their card right away (it refills on its next loop)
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
    if (this.spots.length >= this.fall.maxAtOnce) return null;
    const s = this.makeSpot(photoId, now + Math.max(0.5, lead), Math.max(this.fall.hold, hold));
    if (!s) return null;
    this.priority = this.priority.filter((id) => id !== photoId);
    // where it lands, as a cell of the wall's grid, for the guest's mini map
    const rows = Math.max(1, Math.round((this.H / Math.max(1, this.W)) * this.cols * (4 / 3)));
    return {
      col: clamp(Math.floor((s.x / Math.max(1, this.W)) * this.cols), 0, this.cols - 1),
      row: clamp(Math.floor((s.y / Math.max(1, this.H)) * rows), 0, rows - 1),
      cols: this.cols,
      rows,
      showAt: s.t0 + T.appear,
      hold: s.hold,
    };
  }

  // ---------- stats ----------

  activity() {
    const v = (this.base * 0.12 * this.fall.speed) / Math.max(1, this.base * 0.8);
    return {
      changing: this.spots.length,
      limit: this.fall.maxAtOnce,
      cells: this.cards.length,
      priority: this.priority.length,
      every: v > 0 ? 1 / (v * Math.max(1, this.lanes.length)) : 0,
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

  /** What each column shows, top to bottom, as a grid for the stats window. */
  cellIds(): (string | null)[] {
    const rows = this.grid().rows;
    const out: (string | null)[] = [];
    const visible = this.lanes.map((l) => l.cards.filter((c) => c.y + c.h / 2 > 0 && c.y - c.h / 2 < this.H).sort((a, b) => a.y - b.y));
    for (let r = 0; r < rows; r++) for (const v of visible) out.push(v[r]?.photoId ?? null);
    return out;
  }

  grid() {
    const rows = Math.max(1, ...this.lanes.map((l) => l.cards.filter((c) => c.y + c.h / 2 > 0 && c.y - c.h / 2 < this.H).length));
    return { cols: this.lanes.length || this.cols, rows };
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
    for (const s of [...this.spots]) this.stepSpot(s, now);

    const fall = this.base * 0.12 * this.fall.speed * dt;
    const follow = 1 - Math.pow(0.002, dt);
    for (const lane of this.lanes) {
      for (const c of lane.cards) c.y += fall * lane.v;
      // a card fully below the wall loops back above the top one with the next photo
      for (const c of lane.cards) {
        if (c.claimed || c.y - c.h / 2 <= this.H + this.base * 0.1) continue;
        const top = Math.min(...lane.cards.filter((o) => o !== c).map((o) => o.y - o.h / 2));
        this.assign(c, this.take(this.allReady()));
        this.sizeCard(c);
        c.y = top - this.gap() - c.h / 2;
        c.ox = 0;
        c.oy = 0;
        c.jx = (this.rng() * 2 - 1) * this.base * 0.05;
        this.swaps++;
      }
      for (const c of lane.cards) {
        const bx = lane.x + c.jx + Math.sin(this.time * 0.6 + c.phase) * this.base * 0.03;
        const by = c.y;
        let tx = 0;
        let ty = 0;
        const push = (cx: number, cy: number, hw: number, hh: number) => {
          const ax = hw + c.w * 0.45;
          const ay = hh + c.h * 0.45;
          const dx = bx - cx;
          const dy = by - cy;
          const d = Math.hypot(dx / ax, dy / ay);
          if (d >= 1) return;
          if (d < 0.05) {
            tx += (c.phase > Math.PI ? 1 : -1) * ax;
            return;
          }
          tx += dx / d - dx;
          ty += dy / d - dy;
        };
        for (const s of this.spots) {
          if (s.phase === "booked" || s.join === c) continue;
          push(s.x, s.y, (s.w * s.scale) / 2 + this.base * 0.08, (s.h * s.scale) / 2 + this.base * 0.08);
        }
        for (const o of this.obstacles) push(o.x + o.w / 2, o.y + o.h / 2, o.w / 2 + this.base * 0.06, o.h / 2 + this.base * 0.06);
        c.ox += (tx - c.ox) * follow;
        c.oy += (ty - c.oy) * follow;
        c.el.style.transform = `translate3d(${bx + c.ox - c.w / 2}px,${by + c.oy - c.h / 2}px,0) rotate(${c.rot}deg)`;
      }
    }
  }

  destroy() {
    this.ro?.disconnect();
    this.layer.remove();
    this.cards = [];
    this.lanes = [];
    this.spots = [];
  }

  // ---------- new photos ----------

  private startWaiting(now: number) {
    if (!this.priority.length || this.spots.length >= this.fall.maxAtOnce) return;
    const i = this.priority.findIndex((id) => this.ready.has(id));
    if (i < 0) return;
    const id = this.priority[i];
    if (this.makeSpot(id, now, this.fall.hold)) this.priority.splice(i, 1);
  }

  private makeSpot(photoId: string, at: number, hold: number): Spot | null {
    const p = this.photos.get(photoId);
    if (!p) return null;
    const { w, h } = this.cardSize(p);
    let k = this.fall.grow;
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
    if (this.fall.caption && (p.name || p.caption)) {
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
    el.style.width = `${w}px`;
    el.style.height = `${h}px`;
    el.style.opacity = "0";
    el.style.borderRadius = this.radiusCss();
    this.layer.append(el);
    const s: Spot = {
      photoId,
      el,
      w,
      h,
      x: place.x,
      y: place.y,
      scale: 0.9,
      rot: 0,
      k,
      big: place.big,
      phase: "booked",
      t0: at,
      hold,
      join: null,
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
      const p = clamp(t / T.appear, 0, 1);
      s.scale = 0.9 + 0.1 * ease(p);
      s.el.style.opacity = String(p);
      if (p >= 1) this.nextPhase(s, "grow", now);
    } else if (s.phase === "grow") {
      const p = clamp(t / T.grow, 0, 1);
      s.scale = 1 + (s.k - 1) * ease(p);
      if (p >= 1) this.nextPhase(s, "hold", now);
    } else if (s.phase === "hold") {
      const cap = s.cap;
      if (cap) cap.style.opacity = String(clamp(Math.min(t / 0.4, (s.hold - t) / 0.3), 0, 1));
      if (t >= s.hold) {
        this.nextPhase(s, "shrink", now);
        s.from = { x: s.x, y: s.y, scale: s.scale };
        s.join = this.nearestCard(s);
        if (s.join) s.join.claimed = true;
      }
    } else if (s.phase === "shrink") {
      const p = clamp(t / T.shrink, 0, 1);
      const e = ease(p);
      const c = s.join;
      const from = s.from!;
      if (c) {
        const cx = c.lane.x + c.jx + c.ox + Math.sin(this.time * 0.6 + c.phase) * this.base * 0.03;
        const cy = c.y + c.oy;
        s.x = from.x + (cx - from.x) * e;
        s.y = from.y + (cy - from.y) * e;
        s.scale = from.scale + (Math.max(c.w / s.w, c.h / s.h) - from.scale) * e;
        s.rot = c.rot * e;
        if (p > 0.7) c.el.style.visibility = "hidden";
      } else {
        s.scale = from.scale + (1 - from.scale) * e;
        s.el.style.opacity = String(1 - e);
      }
      if (p >= 1) {
        if (c) {
          this.assign(c, s.photoId);
          c.el.style.visibility = "";
          c.claimed = false;
        }
        this.dropSpot(s);
        return;
      }
    }
    this.place(s);
  }

  private nextPhase(s: Spot, phase: Phase, now: number) {
    s.phase = phase;
    s.t0 = now;
  }

  private place(s: Spot) {
    // size it for real instead of scaling, so the photo stays sharp when big
    const w = s.w * s.scale;
    const h = s.h * s.scale;
    s.el.style.width = `${w}px`;
    s.el.style.height = `${h}px`;
    s.el.style.transform = `translate3d(${s.x - w / 2}px,${s.y - h / 2}px,0) rotate(${s.rot}deg)`;
    if (s.cap) s.cap.style.fontSize = `${Math.max(6, w * 0.045)}px`;
  }

  private dropSpot(s: Spot) {
    if (s.join) {
      s.join.claimed = false;
      s.join.el.style.visibility = "";
    }
    s.el.remove();
    this.spots = this.spots.filter((x) => x !== s);
  }

  /** The falling photo the new photo glides into: the nearest one fully on the wall that isn't taken. */
  private nearestCard(s: Spot): Card | null {
    let best: Card | null = null;
    let bd = Infinity;
    for (const c of this.cards) {
      if (c.claimed) continue;
      const cy = c.y + c.oy;
      if (cy < c.h || cy > this.H - c.h * 1.5) continue;
      const d = Math.hypot(c.lane.x + c.jx + c.ox - s.x, cy - s.y);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return best;
  }

  // ---------- rotation ----------

  /** Next photo for a falling card: the rotation, skipping what's on screen and guest photos still waiting for their debut. */
  private take(allowRepeat = true): string | null {
    const n = this.order.length;
    if (!n) return null;
    const shown = new Set(this.shownIds());
    const waiting = new Set(this.priority);
    let fallback: string | null = null;
    for (let k = 0; k < n; k++) {
      const i = (this.next + k) % n;
      const id = this.order[i];
      if (!this.ready.has(id) || waiting.has(id)) continue;
      if (shown.has(id)) {
        fallback ??= id;
        continue;
      }
      this.next = (i + 1) % n;
      if (this.next === 0 && this.orderMode === "random") this.reshuffle();
      return id;
    }
    // fewer photos than cards: repeats are fine
    return allowRepeat ? fallback : null;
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
    return Math.max(this.base * 0.1, (this.gapPct / 100) * this.H);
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
  private cardSize(p: WallPhoto | undefined) {
    const aspect = p && p.w && p.h ? clamp(p.w / p.h, 0.66, 1.6) : 4 / 3;
    const area = this.base * this.base * 0.56;
    const w = Math.min(this.base * 0.9, Math.sqrt(area * aspect));
    return { w, h: w / aspect };
  }

  private sizeCard(c: Card) {
    const { w, h } = this.cardSize(c.photoId ? this.photos.get(c.photoId) : undefined);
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
    this.base = this.W / this.cols;
    for (let i = 0; i < this.cols; i++) {
      const lane: Lane = {
        x: (i + 0.5) * this.base,
        v: 0.75 + this.rng() * 0.5,
        cards: [],
      };
      let y = -this.rng() * this.base;
      while (y < this.H + this.base * 1.6) {
        const el = document.createElement("div");
        el.className = "lpw-fall-card";
        const img = document.createElement("img");
        img.className = "lpw-fall-img";
        img.alt = "";
        img.decoding = "async";
        img.draggable = false;
        el.append(img);
        this.layer.append(el);
        const c: Card = {
          el,
          img,
          lane,
          photoId: null,
          w: 0,
          h: 0,
          y: 0,
          jx: (this.rng() * 2 - 1) * this.base * 0.05,
          rot: (this.rng() * 2 - 1) * this.fall.tilt,
          phase: this.rng() * Math.PI * 2,
          ox: 0,
          oy: 0,
          claimed: false,
        };
        this.assign(c, this.take(this.allReady()));
        this.sizeCard(c);
        c.y = y + c.h / 2;
        y += c.h + this.gap();
        lane.cards.push(c);
        this.cards.push(c);
      }
      this.lanes.push(lane);
    }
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

  private allReady() {
    return this.order.every((id) => this.ready.has(id));
  }

  private fillEmpty() {
    let changed = false;
    for (const c of this.cards) {
      if (c.photoId || c.claimed) continue;
      // while photos are still downloading, only distinct ones; repeats once everything is ready
      const id = this.take(this.allReady());
      if (!id) break;
      this.assign(c, id);
      this.sizeCard(c);
      changed = true;
    }
    if (changed) for (const l of this.lanes) this.restack(l);
  }

  /** Re-space a column after its photos changed shape: the lowest card stays, the rest stack above it. */
  private restack(lane: Lane) {
    const cs = [...lane.cards].sort((a, b) => b.y - a.y);
    for (let i = 1; i < cs.length; i++) cs[i].y = cs[i - 1].y - cs[i - 1].h / 2 - this.gap() - cs[i].h / 2;
  }
}

/** CSS the falling engine expects (inject once). */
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
