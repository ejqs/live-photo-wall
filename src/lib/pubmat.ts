import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { assets } from "@/db/schema";
import { HttpError } from "./session";
import { bumpManifest, getSetting, updateSetting } from "./settings";

/**
 * Switch every wall of the event to its pubmat, or back to the photos. Showing the pubmat stops a
 * recap that is playing, so only one thing ever covers the wall.
 */
export async function setPubmatLive(eventId: string, show: boolean) {
  if (show) {
    const p = await getSetting(eventId, "pubmat");
    const ids = [p.assetId, p.tallAssetId].filter((x): x is string => !!x);
    const found = ids.length
      ? await db.select({ id: assets.id }).from(assets).where(and(eq(assets.eventId, eventId), inArray(assets.id, ids)))
      : [];
    if (!found.length) throw new HttpError(400, "Upload the pubmat first (Walls page in the host account).");
  }
  const live = await updateSetting(eventId, "live", (cur) => ({
    ...cur,
    pubmat: show ? (cur.pubmat ?? { shownAt: Date.now() }) : null,
    recap: show ? null : cur.recap,
  }));
  await bumpManifest(eventId);
  return live.pubmat;
}
