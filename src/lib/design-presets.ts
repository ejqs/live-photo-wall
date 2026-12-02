import { PRESETS as MOTION_PRESETS } from "@/wallmotion/builtins";
import { DEFAULT_DESIGN, type Design, type QrLayer, type TextLayer } from "./settings-types";

/**
 * Ready-made looks a new host can start from during setup. Each one is a full wall design plus a
 * motion pace; everything stays editable afterwards in the design editor and on the Motion page.
 */
export type DesignPreset = {
  id: string;
  name: string;
  desc: string;
  /** name of a motion preset in wallmotion/builtins */
  motion: (typeof MOTION_PRESETS)[number]["name"];
  build: (title: string, tagline: string) => Design;
};

const qr = (over: Partial<QrLayer> = {}): QrLayer => ({ ...(DEFAULT_DESIGN.layers.find((l) => l.type === "qr") as QrLayer), ...over });

const text = (id: "title" | "subtitle", over: Partial<TextLayer> & Pick<TextLayer, "text">): TextLayer => ({
  ...(DEFAULT_DESIGN.layers.find((l) => l.id === id) as TextLayer),
  ...over,
});

export const DESIGN_PRESETS: DesignPreset[] = [
  {
    id: "classic",
    name: "Classic",
    desc: "Big bold name across the middle, photos edge to edge. Works for anything.",
    motion: "Default",
    build: (title, tagline) => ({
      ...DEFAULT_DESIGN,
      layers: DEFAULT_DESIGN.layers.map((l) =>
        l.type === "text" && l.id === "title" ? { ...l, text: title } : l.type === "text" && l.id === "subtitle" ? { ...l, text: tagline, hidden: !tagline } : l,
      ),
    }),
  },
  {
    id: "elegant",
    name: "Elegant",
    desc: "Soft spacing, rounded photos and a serif name on a warm fade. Weddings and dinners.",
    motion: "Calm",
    build: (title, tagline) => ({
      background: "#f6f1e9",
      gap: 1.2,
      radius: 6,
      layers: [
        {
          id: "fade",
          type: "gradient",
          name: "Warm fade",
          kind: "linear",
          angle: 180,
          from: "#f6f1e9",
          fromOpacity: 0,
          to: "#f6f1e9",
          toOpacity: 0.95,
          start: 45,
          end: 85,
        },
        text("title", { text: title, font: "serif", size: 11, letterSpacing: 0, weight: 400, color: "#3b2f2a", shadow: false, uppercase: false, x: 50, y: 74, protect: true }),
        text("subtitle", { text: tagline, hidden: !tagline, font: "sans", size: 3, letterSpacing: 0.18, weight: 500, color: "#7a6a5f", shadow: false, uppercase: true, x: 50, y: 85, protect: true }),
        qr({ x: 92, y: 88, cardColor: "#3b2f2a", textColor: "#f6f1e9", inverse: true, style: "rounded" }),
      ],
    }),
  },
  {
    id: "party",
    name: "Party",
    desc: "Dark, punchy and fast. A neon name in the corner and lots of movement.",
    motion: "Lively",
    build: (title, tagline) => ({
      background: "#0b0b12",
      gap: 0.6,
      radius: 3,
      layers: [
        {
          id: "glow",
          type: "gradient",
          name: "Glow",
          kind: "linear",
          angle: 0,
          from: "#0b0b12",
          fromOpacity: 0.92,
          to: "#0b0b12",
          toOpacity: 0,
          start: 0,
          end: 45,
        },
        text("title", { text: title, size: 13, color: "#f0abfc", align: "left", x: 4, y: 80, protect: true }),
        text("subtitle", { text: tagline, hidden: !tagline, size: 3.4, color: "#67e8f9", align: "left", x: 4.4, y: 91, protect: true }),
        qr({ x: 92, y: 18, cardColor: "#f0abfc", textColor: "#0b0b12", style: "dots" }),
      ],
    }),
  },
  {
    id: "minimal",
    name: "Minimal",
    desc: "Photos first. Just a small name in the corner and the QR code.",
    motion: "Default",
    build: (title, tagline) => ({
      background: "#000000",
      gap: 0,
      radius: 0,
      layers: [
        { id: "dim", type: "dim", name: "Dim", amount: 0.5, mode: "bottom" },
        text("title", { text: title, font: "sans", size: 4.2, letterSpacing: 0, weight: 700, uppercase: false, align: "left", x: 3, y: 88, protect: true }),
        text("subtitle", { text: tagline, hidden: !tagline, font: "sans", size: 2.4, weight: 400, align: "left", x: 3, y: 94, protect: true }),
        qr({ x: 92, y: 85, style: "classic", label: "Scan to add yours" }),
      ],
    }),
  },
];

export function designPreset(id: string) {
  return DESIGN_PRESETS.find((p) => p.id === id);
}
