import type { Design, FallSettings, PlaylistSettings, WallLayout } from "@/lib/settings-types";
import type { MotionSliders } from "@/wallmotion/types";

export type WallPhoto = {
  id: string;
  hash: string;
  source: "guest" | "roster";
  name: string | null;
  caption: string | null;
  w: number;
  h: number;
  /** ms epoch when approved (newer guest photos jump the queue once) */
  at: number;
  /** already shown on a wall at least once (its first appearance stays out of safe zones) */
  shown?: boolean;
};

export type WallPubmat = {
  url: string;
  /** for tall (portrait) walls, if the hosts uploaded one */
  tallUrl: string | null;
  fit: "contain" | "cover";
  backdrop: "blur" | "color";
  color: string;
  /** ms epoch (server time) it was switched on; null = the photos are showing */
  shownAt: number | null;
};

export type WallFont = { id: string; family: string; url: string };

export type WallManifest = {
  version: number;
  wall: { id: string; name: string; cols: number; rows: number; showQr: boolean; primary: boolean };
  eventName: string;
  design: Design;
  designVersion: number;
  motion: {
    version: number;
    sliders: MotionSliders;
    /** effect file as JSON text (validated on the server, re-validated on the wall) */
    effect: string;
    effectName: string;
    params: Record<string, number>;
    /** missing in manifests saved before the falling layout: grid */
    layout?: WallLayout;
    fall?: FallSettings;
  };
  playlist: PlaylistSettings;
  qrUrl: string;
  /** show / hide pressed on the stats screen, by countdown layer id (missing = automatic) */
  countdowns?: Record<string, "show" | "hide">;
  /** when each on-cue timer countdown was started (ISO, server clock), by layer id */
  timers?: Record<string, string>;
  /** the recap is playing on every wall (Recap page or stats screen); the wall fetches it from /api/wall/recap */
  recap?: { startedAt: number; duration: number } | null;
  /** the event's pubmat, when one is uploaded; shownAt set = it covers the wall right now */
  pubmat?: WallPubmat | null;
  fonts: WallFont[];
  assets: Record<string, string>;
  photos: WallPhoto[];
  resyncAt: number | null;
};

export const imgUrl = (kind: "view" | "thumb" | "orig", hash: string) =>
  `/img/${kind}/${hash}.${kind === "orig" ? "jpg" : "webp"}`;

/** What the wall page and the stats window read from either engine (grid or falling). */
export type EngineView = {
  swaps: number;
  isReady: (id: string) => boolean;
  activity: () => { changing: number; limit: number; cells: number; priority: number; every: number; maxChanging: number };
  upNext: (n: number) => string[];
  cellIds: () => (string | null)[];
  blockedCells: () => number[];
  rosterOnlyCells: () => number[];
  safeCells: () => number[];
  grid: () => { cols: number; rows: number };
};
