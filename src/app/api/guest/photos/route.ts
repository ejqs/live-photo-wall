import { eventOfAnyLink, guestIdFromCookie } from "@/lib/guest";
import { myPhotos } from "@/lib/guest-photos";

export const dynamic = "force-dynamic";

/** The guest's own photos at the event behind ?u=<guest link>. */
export async function GET(request: Request) {
  const eventId = await eventOfAnyLink(new URL(request.url).searchParams.get("u") ?? "");
  const id = eventId ? await guestIdFromCookie(eventId) : null;
  if (!id) return Response.json({ photos: [] });
  return Response.json({ photos: await myPhotos(id) }, { headers: { "Cache-Control": "no-store" } });
}
