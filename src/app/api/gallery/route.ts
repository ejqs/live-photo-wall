import crypto from "node:crypto";
import { eventBySlug } from "@/lib/events";
import { eventForLink } from "@/lib/guest";
import { galleryItems } from "@/lib/guest-photos";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

/**
 * Everyone's approved photos for one event, picked by its guest link (?u=) or its public page (?e=).
 * Cheap to poll: answers 304 when nothing changed.
 */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const viaLink = q.get("u");
  const eventId = viaLink ? await eventForLink(viaLink) : (await eventBySlug(q.get("e") ?? ""))?.id;
  if (!eventId) return Response.json({ items: [] });
  const s = await getSettings(eventId, ["guest", "landing"]);
  const allowed = viaLink ? s.guest.gallery : s.landing.published && s.landing.galleryLink;
  if (!allowed) return Response.json({ items: [] });
  const items = await galleryItems(eventId);
  const etag = `"${crypto.createHash("sha1").update(JSON.stringify(items.map((i) => [i.id, i.caption]))).digest("base64url")}"`;
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: { ETag: etag } });
  return Response.json({ items }, { headers: { ETag: etag, "Cache-Control": "no-cache" } });
}
