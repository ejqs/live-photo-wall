import { z } from "zod";
import type { RecapSettings } from "./types";

const id = z.string().min(1).max(40);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const text = (max: number) => z.string().max(max);
const secs = z.number().min(0.4).max(600);

const Scene = z.discriminatedUnion("type", [
  z.object({ id, type: z.literal("title"), text: text(200), subtitle: text(200), seconds: secs, background: color, imageAssetId: z.string().uuid().nullable() }),
  z.object({
    id,
    type: z.literal("moment"),
    photoId: z.string().uuid().nullable(),
    title: text(200),
    subtitle: text(200),
    seconds: secs,
    motion: z.enum(["zoom-in", "zoom-out", "pan", "still"]),
    showName: z.boolean(),
  }),
  z.object({
    id,
    type: z.literal("photos"),
    from: z.enum(["guests", "roster", "all", "picked"]),
    photoIds: z.array(z.string().uuid()).max(2000),
    order: z.enum(["time", "random"]),
    style: z.enum(["slideshow", "collage", "mosaic"]),
    perPhoto: z.number().min(0.4).max(30),
    seconds: secs,
    limit: z.number().int().min(0).max(5000),
    captions: z.boolean(),
    title: text(200),
  }),
]);

export const RecapSchema = z.object({
  scenes: z.array(Scene).max(100),
  font: z.string().min(1).max(60),
  textColor: color,
  background: color,
  musicAssetId: z.string().uuid().nullable(),
  musicVolume: z.number().min(0).max(1),
  version: z.number().int().min(0),
}) satisfies z.ZodType<RecapSettings>;

export const RecapSize = z.enum(["1920x1080", "3840x2160", "1080x1920"]);
export type RecapRenderOptions = { size: z.infer<typeof RecapSize> };
