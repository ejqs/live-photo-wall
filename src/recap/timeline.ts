import type { RecapData, RecapPhoto, RecapPhotosScene, RecapScene } from "./types";

/** seconds two scenes overlap while one fades into the next */
export const SCENE_FADE = 0.8;
/** seconds two photos of a slideshow overlap */
export const PHOTO_FADE = 0.7;
/** collage: most photos on the table at once, and how long a full table holds */
export const COLLAGE_PAGE = 7;
export const COLLAGE_HOLD = 1.5;
/** fade to black at the very end */
export const END_FADE = 1.2;

export type TimedScene = {
  scene: RecapScene;
  index: number;
  start: number;
  dur: number;
  /** photos this scene plays, in order (one for a moment, none for a title) */
  photos: RecapPhoto[];
};

export type Timeline = { duration: number; scenes: TimedScene[] };

/** Small seeded random, so every wall and the MP4 shuffle the same way. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function scenePhotos(scene: RecapPhotosScene, all: RecapPhoto[]): RecapPhoto[] {
  let list: RecapPhoto[];
  if (scene.from === "picked") {
    const byId = new Map(all.map((p) => [p.id, p]));
    list = scene.photoIds.map((id) => byId.get(id)).filter((p): p is RecapPhoto => !!p);
  } else {
    // in order: the roster as it was uploaded (file name order), then guest photos by when they were taken
    const roster = scene.from === "guests" ? [] : all.filter((p) => p.source === "roster");
    const guests = scene.from === "roster" ? [] : all.filter((p) => p.source === "guest").sort((a, b) => a.at - b.at);
    list = [...roster, ...guests];
  }
  if (scene.order === "random") {
    const r = rng(hashString(scene.id));
    list = [...list];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
  }
  return scene.limit > 0 ? list.slice(0, scene.limit) : list;
}

/** Collage pages: how many photos land on each page. */
export function collagePages(n: number) {
  const pages = Math.ceil(n / COLLAGE_PAGE);
  if (!pages) return [];
  // spread evenly so the last page isn't a lonely photo
  const base = Math.floor(n / pages);
  const extra = n % pages;
  return Array.from({ length: pages }, (_, i) => base + (i < extra ? 1 : 0));
}

export function sceneDuration(scene: RecapScene, photos: RecapPhoto[], assets: Record<string, string> = {}): number {
  const per = Math.max(0.4, (scene as RecapPhotosScene).perPhoto ?? 0);
  switch (scene.type) {
    case "title":
      return Math.max(1, scene.seconds);
    case "image":
      return scene.assetId && assets[scene.assetId] ? Math.max(1, scene.seconds) : 0;
    case "moment":
      return photos.length ? Math.max(1, scene.seconds) : 0;
    case "photos":
      if (!photos.length) return 0;
      if (scene.style === "mosaic") return Math.max(3, scene.seconds);
      if (scene.style === "collage") return collagePages(photos.length).reduce((s, k) => s + k * per + COLLAGE_HOLD, 0);
      return photos.length * per + PHOTO_FADE;
  }
}

/** Lay the scenes end to end, each fading into the next. Scenes with nothing to show are skipped. */
export function buildTimeline(data: RecapData): Timeline {
  const byId = new Map(data.photos.map((p) => [p.id, p]));
  const out: TimedScene[] = [];
  let t = 0;
  data.recap.scenes.forEach((scene, index) => {
    const photos = scene.type === "photos" ? scenePhotos(scene, data.photos) : scene.type === "moment" ? [byId.get(scene.photoId ?? "")].filter((p): p is RecapPhoto => !!p) : [];
    const dur = sceneDuration(scene, photos, data.assets);
    if (dur <= 0) return;
    const start = out.length ? t - SCENE_FADE : 0;
    out.push({ scene, index, start, dur, photos });
    t = start + dur;
  });
  return { duration: t, scenes: out };
}

/** Scenes on screen at time t, with their opacity (the later one fades in over the earlier). */
export function activeScenes(tl: Timeline, t: number): { s: TimedScene; local: number; opacity: number }[] {
  const out: { s: TimedScene; local: number; opacity: number }[] = [];
  for (const s of tl.scenes) {
    if (t < s.start || t >= s.start + s.dur) continue;
    const local = t - s.start;
    const fadeIn = s.index === tl.scenes[0]?.index ? Math.min(1, local / 0.6) : Math.min(1, local / SCENE_FADE);
    out.push({ s, local, opacity: fadeIn });
  }
  return out;
}

/** Opacity of the whole picture: fades to black over the last moment. */
export function masterOpacity(tl: Timeline, t: number) {
  if (t >= tl.duration) return 0;
  return Math.min(1, Math.max(0, (tl.duration - t) / END_FADE));
}

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
export const easeInOut = (x: number) => {
  const v = clamp01(x);
  return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2;
};

export function fmtTime(s: number) {
  const v = Math.max(0, Math.floor(s));
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`;
}
