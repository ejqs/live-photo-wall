import { DEFAULT_RECAP, type RecapSettings } from "@/recap/types";
import { DEFAULT_SLIDERS, type MotionSliders } from "@/wallmotion/types";

/** Built-in fonts. Uploaded fonts are referenced by asset id. */
export const SYSTEM_FONTS = {
  display: { label: "Anton (built-in display)", css: "var(--font-display), Impact, sans-serif" },
  sans: { label: "Inter (built-in)", css: "var(--font-inter), system-ui, sans-serif" },
  serif: { label: "Serif (system)", css: "Georgia, 'Times New Roman', serif" },
} as const;
export type SystemFont = keyof typeof SYSTEM_FONTS;

export type EventSettings = {
  name: string;
  /** ISO time the event ends: the landing page switches to "after" mode, retention counts from here */
  endsAt: string | null;
  retentionDays: number;
  /** Public base URL used for the QR and links, if different from the app URL (custom domain). */
  publicUrl: string | null;
};

export type LogoPosition = "bottom" | "top";

export type GuestPageSettings = {
  open: boolean;
  library: boolean;
  camera: boolean;
  captionRequired: boolean;
  gallery: boolean;
  countdown: boolean;
  autoApprove: boolean;
  perGuest: number;
  headline: string;
  intro: string;
  buttonColor: string;
  showLogos: boolean;
  logoPosition: LogoPosition;
  logoAssetIds: string[];
  header: "strip" | "image";
  headerAssetId: string | null;
};

type LayerBase = {
  id: string;
  name: string;
  hidden?: boolean;
  /** cells under this layer only play roster photos, so no guest photo is hidden behind it (always on for a floating QR) */
  protect?: boolean;
};
export type TextLayer = LayerBase & {
  type: "text";
  text: string;
  font: string; // SystemFont key or asset id
  size: number; // % of canvas height
  letterSpacing: number; // em
  weight: number;
  color: string;
  shadow: boolean;
  uppercase: boolean;
  align: "left" | "center" | "right";
  x: number; // % of width (anchor depends on align)
  y: number; // % of height (center)
};
export type ImageLayer = LayerBase & {
  type: "image";
  assetId: string | null;
  x: number;
  y: number;
  w: number;
  opacity: number;
  /** drawn under the photos, as a wall background (shows between falling photos and in grid gaps) */
  behind?: boolean;
  /** behind only: stretch to cover the whole wall instead of using x, y and w */
  fill?: boolean;
};
export type QrLayer = LayerBase & {
  type: "qr";
  x: number;
  y: number;
  size: number; // % of height (free placement only)
  /** sit in the grid cell under (x, y), sized to it; no photos play there. Missing means true. */
  cell?: boolean;
  style: "classic" | "dots" | "rounded";
  logoAssetId: string | null;
  inverse: boolean;
  label: string;
  cardColor: string;
  textColor: string;
};
export type DimLayer = LayerBase & { type: "dim"; amount: number; mode: "even" | "bottom" | "top" | "center" };
/**
 * A safe zone: a rectangle (center x/y, width/height, all in % of the wall) where a guest's photo
 * never makes its first appearance. It can rotate in there later. Invisible on the wall.
 */
export type ZoneLayer = LayerBase & { type: "zone"; x: number; y: number; w: number; h: number };
/** A color fade over the whole wall, e.g. darker at the bottom so text stays readable. */
export type GradientLayer = LayerBase & {
  type: "gradient";
  kind: "linear" | "radial";
  /** linear only: direction in degrees (0 = fades toward the top, 180 = toward the bottom) */
  angle: number;
  from: string;
  fromOpacity: number;
  to: string;
  toOpacity: number;
  /** where the fade starts and ends, in % along the gradient */
  start: number;
  end: number;
  /** drawn under the photos, as a wall background */
  behind?: boolean;
};
/**
 * A countdown to a moment (midnight, the first dance, a speech) drawn over the photos, which keep
 * playing behind it. At zero it shows `endText` for `endMinutes` (0 = until it's removed), then hides.
 */
export type CountdownLayer = LayerBase & {
  type: "countdown";
  /**
   * "time" (or missing): counts down to `target`. "timer": counts down `timerSeconds` from when
   * someone presses Start on the stats screen, on every wall at once.
   */
  mode?: "time" | "timer";
  /** ISO time it counts down to; null until the host picks one */
  target: string | null;
  /** length of a timer countdown, in seconds (default 5 minutes) */
  timerSeconds?: number;
  /** appear only this many minutes before the target; 0 or missing = on screen all along */
  showMinutes?: number;
  /** small line above the numbers, e.g. "Countdown to midnight" */
  label: string;
  /** shown at zero; empty hides the countdown right away */
  endText: string;
  /** minutes the end text stays up; 0 keeps it up */
  endMinutes: number;
  /** clock: 01:23:45. units: big numbers with "hours / minutes / seconds" under them */
  style: "clock" | "units";
  font: string;
  size: number; // % of canvas height (the numbers)
  weight: number;
  color: string;
  shadow: boolean;
  /** a soft panel behind it so it reads over busy photos */
  card: boolean;
  cardColor: string;
  cardOpacity: number;
  align: "left" | "center" | "right";
  x: number;
  y: number;
};
export type DesignLayer = TextLayer | ImageLayer | QrLayer | DimLayer | ZoneLayer | GradientLayer | CountdownLayer;

export type Design = {
  background: string;
  /** gap between cells in % of canvas height */
  gap: number;
  /** corner radius of cells in % of cell height */
  radius: number;
  layers: DesignLayer[];
};

export type DesignSettings = { draft: Design; published: Design; publishedVersion: number; publishedAt: string | null };

export type CustomEffect = { id: string; name: string; code: string };

/** How the wall lays out photos: a grid of cells that swap, or loose columns of photos falling slowly. */
export type WallLayout = "grid" | "fall";

/** The falling layout: photos drift down in loose columns, and a new guest photo grows big for a moment. */
export type FallSettings = {
  /** fall speed multiplier (1 = a photo's height every few seconds) */
  speed: number;
  /** how big a new guest photo grows, in photo widths */
  grow: number;
  /** seconds a new guest photo stays big */
  hold: number;
  /** most new guest photos big at the same time */
  maxAtOnce: number;
  /** most tilt of a falling photo, in degrees */
  tilt: number;
  /** show the guest's name and caption on the big photo */
  caption: boolean;
};

export const DEFAULT_FALL: FallSettings = { speed: 1, grow: 3, hold: 6, maxAtOnce: 3, tilt: 3, caption: true };

export type MotionSettings = {
  /** missing on events saved before the falling layout existed: grid */
  layout: WallLayout;
  fall: FallSettings;
  preset: string;
  sliders: MotionSliders;
  effectId: string; // "builtin" or a custom effect id
  custom: CustomEffect[];
  /** slider values for custom effect params, by effect id */
  params: Record<string, Record<string, number>>;
  version: number;
};

export type PlaylistSettings = {
  order: "filename" | "random" | "guests-first";
  /** how long a fast-lane photo stays before it can be swapped out */
  fastLaneHold: number;
  /** seconds of notice the guest gets before their photo lands */
  fastLaneLead: number;
};

export type LandingSettings = {
  published: boolean;
  introDuring: string;
  introAfter: string;
  liveStrip: boolean;
  galleryLink: boolean;
  showVideo: boolean;
};

export type SettingsMap = {
  event: EventSettings;
  guest: GuestPageSettings;
  design: DesignSettings;
  motion: MotionSettings;
  playlist: PlaylistSettings;
  landing: LandingSettings;
  manifest: { version: number };
  /** First-run setup for a new host. Events created before onboarding existed are marked done by the migration. */
  onboarding: OnboardingSettings;
  live: LiveSettings;
  /** the same-day edit: a recap video made of scenes (Recap page) */
  recap: RecapSettings;
  /** the event's pubmat (poster), shown full screen on every wall on cue */
  pubmat: PubmatSettings;
};

/**
 * The event's pubmat: one uploaded poster the hosts can switch every wall to (stats screen or
 * Walls page). It covers everything (photos, QR, countdowns) until they switch back.
 */
export type PubmatSettings = {
  /** the poster, any shape */
  assetId: string | null;
  /** optional second version for tall (portrait) walls */
  tallAssetId: string | null;
  /** contain: the whole poster shows, with a backdrop around it; cover: fills the wall, edges may be cut */
  fit: "contain" | "cover";
  /** what shows around a contained poster: a blurred copy of it, or a plain color */
  backdrop: "blur" | "color";
  color: string;
};

export type OnboardingSettings = {
  completedAt: string | null;
  /** Finished with "Skip for now" instead of going through every step. */
  skipped: boolean;
  /** The "Getting started" checklist on the overview was dismissed. */
  checklistHidden: boolean;
};
export type SettingsKey = keyof SettingsMap;

/**
 * Live controls from the stats screen. Countdowns: "show" / "hide" by layer id; missing = automatic.
 * Timers: when each timer countdown was started (ISO, server clock), by layer id; missing = not started.
 */
export type LiveSettings = {
  countdowns: Record<string, "show" | "hide">;
  timers: Record<string, string>;
  /** the recap is playing on every wall, from this moment (ms epoch, server time); null = not playing */
  recap: { startedAt: number; duration: number } | null;
  /** the pubmat covers every wall since this moment (ms epoch, server time); null = not showing */
  pubmat: { shownAt: number } | null;
};

export const DEFAULT_DESIGN: Design = {
  background: "#000000",
  gap: 0,
  radius: 0,
  layers: [
    { id: "dim", type: "dim", name: "Dim", amount: 0.4, mode: "even" },
    {
      id: "title",
      type: "text",
      name: "Title",
      text: "YOUR EVENT",
      font: "display",
      size: 16,
      letterSpacing: 0.03,
      weight: 400,
      color: "#ffffff",
      shadow: true,
      uppercase: true,
      align: "center",
      x: 50,
      y: 44,
    },
    {
      id: "subtitle",
      type: "text",
      name: "Subtitle",
      text: "your tagline goes here",
      font: "sans",
      size: 3.6,
      letterSpacing: 0.02,
      weight: 500,
      color: "#ffffff",
      shadow: true,
      uppercase: false,
      align: "center",
      x: 50,
      y: 57,
    },
    {
      id: "qr",
      type: "qr",
      name: "Guest QR",
      x: 91,
      y: 82,
      size: 22,
      cell: true,
      style: "rounded",
      logoAssetId: null,
      inverse: false,
      label: "Add your photo",
      cardColor: "#ffffff",
      textColor: "#09090b",
    },
  ],
};

export const DEFAULTS: SettingsMap = {
  live: { countdowns: {}, timers: {}, recap: null, pubmat: null },
  pubmat: { assetId: null, tallAssetId: null, fit: "contain", backdrop: "blur", color: "#000000" },
  recap: DEFAULT_RECAP,
  onboarding: { completedAt: null, skipped: false, checklistHidden: false },
  event: { name: "Your Event", endsAt: null, retentionDays: 30, publicUrl: null },
  guest: {
    open: true,
    library: true,
    camera: true,
    captionRequired: false,
    gallery: true,
    countdown: true,
    autoApprove: false,
    perGuest: 10,
    headline: "Add your photo to the wall",
    intro: "Share a favorite memory. It shows up on the big screen after a quick review by the hosts.",
    buttonColor: "#18181b",
    showLogos: true,
    logoPosition: "bottom",
    logoAssetIds: [],
    header: "strip",
    headerAssetId: null,
  },
  design: { draft: DEFAULT_DESIGN, published: DEFAULT_DESIGN, publishedVersion: 1, publishedAt: null },
  motion: { layout: "grid", fall: DEFAULT_FALL, preset: "Default", sliders: DEFAULT_SLIDERS, effectId: "builtin", custom: [], params: {}, version: 1 },
  playlist: { order: "filename", fastLaneHold: 10, fastLaneLead: 3 },
  landing: {
    published: false,
    introDuring: "Share a favorite memory and watch it appear on the big screen tonight.",
    introAfter: "Thank you for every photo you shared. Here is the wall, all in one place.",
    liveStrip: true,
    galleryLink: true,
    showVideo: false,
  },
  manifest: { version: 1 },
};
