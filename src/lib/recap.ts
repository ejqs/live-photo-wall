import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { assets, settings } from "@/db/schema";
import { buildTimeline } from "@/recap/timeline";
import type { RecapData } from "@/recap/types";
import { assetUrl } from "./manifest";
import { rotationPhotos } from "./photos";
import { HttpError } from "./session";
import { bumpManifest, getSettings, updateSetting } from "./settings";

/** The recap and everything it plays: approved photos still on the wall, fonts, images and music. */
export async function recapData(eventId: string): Promise<RecapData> {
  const [s, list, assetRows] = await Promise.all([getSettings(eventId, ["event", "recap"]), rotationPhotos(eventId), db.select().from(assets).where(eq(assets.eventId, eventId))]);
  const recap = s.recap;
  // never saved yet: open on the event's own name
  if (!recap.version) {
    recap.scenes = recap.scenes.map((sc) => (sc.type === "title" && sc.id === "open" ? { ...sc, text: s.event.name } : sc));
  }
  return {
    recap,
    eventName: s.event.name,
    photos: list.map((p) => ({
      id: p.id,
      hash: p.hash,
      source: p.source,
      name: p.guestName,
      caption: p.caption,
      w: p.width,
      h: p.height,
      at: (p.takenAt ?? p.createdAt).getTime(),
    })),
    fonts: assetRows.filter((a) => a.kind === "font").map((a) => ({ id: a.id, family: `lpw-${a.id.slice(0, 8)}`, url: assetUrl(a.id) })),
    assets: Object.fromEntries(assetRows.filter((a) => a.kind === "image" || a.kind === "audio").map((a) => [a.id, assetUrl(a.id)])),
  };
}

/**
 * The event pubmat's image ids (poster, tall version), if the hosts set one, so the recap editor can
 * offer it first. Read straight from the "pubmat" setting so this works whether or not it exists yet.
 */
export async function pubmatAssetIds(eventId: string): Promise<string[]> {
  const row = await db.query.settings.findFirst({ where: and(eq(settings.eventId, eventId), eq(settings.key, "pubmat")) });
  const v = (row?.value ?? {}) as { assetId?: unknown; tallAssetId?: unknown };
  return [v.assetId, v.tallAssetId].filter((x): x is string => typeof x === "string");
}

/** seconds the walls get to download the recap's photos before it starts */
export const RECAP_LEAD_MS = 8000;

/** Start the recap on every wall of the event (a few seconds from now), or stop it. */
export async function setRecapLive(eventId: string, play: boolean) {
  let live: { startedAt: number; duration: number } | null = null;
  if (play) {
    const data = await recapData(eventId);
    const { duration } = buildTimeline(data);
    if (duration <= 0) throw new HttpError(400, "The recap has nothing to play yet. Add a scene with photos.");
    live = { startedAt: Date.now() + RECAP_LEAD_MS, duration };
  }
  await updateSetting(eventId, "live", (cur) => ({ ...cur, recap: live }));
  await bumpManifest(eventId);
  return live;
}
