import "server-only";
import { Readable } from "node:stream";
import { latestVideo } from "@/lib/landing";
import { getSetting } from "@/lib/settings";
import { storage } from "@/lib/storage";

/** An event's wall video for its public page (only when the admin turned it on). */
export async function videoResponse(eventId: string | null | undefined): Promise<Response> {
  if (!eventId) return new Response("Not found", { status: 404 });
  const landing = await getSetting(eventId, "landing");
  if (!landing.published || !landing.showVideo) return new Response("Not found", { status: 404 });
  const row = await latestVideo(eventId);
  if (!row?.key) return new Response("Not found", { status: 404 });
  const signed = await storage().signedUrl(row.key, 6 * 3600);
  if (signed) return Response.redirect(signed, 302);
  const stream = await storage().stream(row.key);
  if (!stream) return new Response("Not found", { status: 404 });
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    headers: { "Content-Type": "video/mp4", ...(row.bytes ? { "Content-Length": String(row.bytes) } : {}), "Cache-Control": "private, max-age=3600" },
  });
}
