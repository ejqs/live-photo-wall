/**
 * Recap (same-day edit): a short video of the event's photos, put together on the Recap page from
 * scenes, played on the walls at the end of the night or rendered to an MP4 by the worker.
 */
import type { WallFont } from "@/wall/types";

/** How a single photo moves while it's on screen. */
export type RecapMotion = "zoom-in" | "zoom-out" | "pan" | "still";

type SceneBase = { id: string };

/** Text on a color (or an uploaded image): the opening title, a chapter, a thank-you. */
export type RecapTitleScene = SceneBase & {
  type: "title";
  text: string;
  subtitle: string;
  seconds: number;
  /** color behind the text; an image asset covers it when set */
  background: string;
  imageAssetId: string | null;
  /** how much the background image is darkened so the text reads (0..0.9); missing = 0.35 */
  dim?: number;
  /** background: the image fills behind the text. title: the image IS the title (a logo or title graphic), centered in place of the text. Missing = background */
  imageRole?: "background" | "title";
};

/** An uploaded image on its own: the event pubmat, a title graphic, a sponsor slide. */
export type RecapImageScene = SceneBase & {
  type: "image";
  assetId: string | null;
  seconds: number;
  /** contain: the whole image shows; cover: it fills the screen, edges may be cut */
  fit: "contain" | "cover";
  /** around a contained image: a blurred copy of it, or the recap's background (image or color) */
  backdrop: "blur" | "background";
  motion: RecapMotion;
};

/** One photo, big, with a line of text: a moment the hosts want to highlight. */
export type RecapMomentScene = SceneBase & {
  type: "moment";
  photoId: string | null;
  title: string;
  subtitle: string;
  seconds: number;
  motion: RecapMotion;
  /** show who shared it (guest photos) */
  showName: boolean;
};

export type RecapPhotoSource = "guests" | "roster" | "all" | "picked";
/** slideshow: one photo at a time. collage: photos drop onto a table, a few per page. mosaic: every photo at once. */
export type RecapPhotosStyle = "slideshow" | "collage" | "mosaic";

/** A run of photos: the guests', the roster's, everyone's or a hand-picked set. */
export type RecapPhotosScene = SceneBase & {
  type: "photos";
  from: RecapPhotoSource;
  /** "picked" only, in this order */
  photoIds: string[];
  order: "time" | "random";
  style: RecapPhotosStyle;
  /** slideshow and collage: seconds each photo gets */
  perPhoto: number;
  /** mosaic: how long the whole scene lasts */
  seconds: number;
  /** most photos to use, 0 = all of them */
  limit: number;
  /** guest name and caption under each photo */
  captions: boolean;
  /** optional heading shown over the first seconds of the scene */
  title: string;
};

export type RecapScene = RecapTitleScene | RecapImageScene | RecapMomentScene | RecapPhotosScene;

export type RecapSettings = {
  scenes: RecapScene[];
  /** SystemFont key or font asset id, for titles */
  font: string;
  textColor: string;
  /** behind collage and mosaic scenes (under the background image, if any) */
  background: string;
  /**
   * one image behind every scene, for a consistent look (a pubmat, a texture): behind title cards,
   * collages and mosaics, and around photos instead of their blurred copy. null = none
   */
  backgroundAssetId: string | null;
  /** how much the background image is darkened (0..0.9) */
  backgroundDim: number;
  musicAssetId: string | null;
  /** 0..1 */
  musicVolume: number;
  /** 0 until the hosts first save it */
  version: number;
};

export type RecapPhoto = {
  id: string;
  hash: string;
  source: "guest" | "roster";
  name: string | null;
  caption: string | null;
  w: number;
  h: number;
  /** ms epoch the photo was taken (or shared, when the date is unknown) */
  at: number;
};

/** Everything a player needs: the edit plus the photos, fonts and files it points to. */
export type RecapData = {
  recap: RecapSettings;
  eventName: string;
  photos: RecapPhoto[];
  fonts: WallFont[];
  /** image and audio asset urls by id */
  assets: Record<string, string>;
};

export const DEFAULT_RECAP: RecapSettings = {
  font: "display",
  textColor: "#ffffff",
  background: "#111111",
  backgroundAssetId: null,
  backgroundDim: 0.3,
  musicAssetId: null,
  musicVolume: 0.8,
  version: 0,
  scenes: [
    { id: "open", type: "title", text: "Your Event", subtitle: "Our day in photos", seconds: 5, background: "#000000", imageAssetId: null },
    { id: "roster", type: "photos", from: "roster", photoIds: [], order: "time", style: "slideshow", perPhoto: 3, seconds: 12, limit: 12, captions: false, title: "" },
    { id: "guests", type: "photos", from: "guests", photoIds: [], order: "time", style: "collage", perPhoto: 1.6, seconds: 12, limit: 0, captions: true, title: "From your phones" },
    { id: "all", type: "photos", from: "all", photoIds: [], order: "random", style: "mosaic", perPhoto: 2, seconds: 12, limit: 0, captions: false, title: "Thank you" },
  ],
};
