import { sseResponse } from "@/lib/bus";
import { eventOfAnyLink, guestIdFromCookie } from "@/lib/guest";

export const dynamic = "force-dynamic";

/** Live updates for one guest (?u=<guest link>): their photo status changes and fast-lane countdowns. */
export async function GET(request: Request) {
  const eventId = await eventOfAnyLink(new URL(request.url).searchParams.get("u") ?? "");
  if (!eventId) return new Response("Unknown link", { status: 404 });
  const id = await guestIdFromCookie(eventId);
  return sseResponse(request, {
    eventId,
    filter: (e) => {
      if (e.type === "gallery") return { type: "gallery" };
      if (!id) return null;
      if (e.type === "guest" && e.guestId === id) return { type: "photo", photoId: e.photoId };
      if (e.type === "reservation" && e.guestId === id) {
        // send "time remaining" so phone clock skew does not matter
        return { type: "reservation", photoId: e.photoId, row: e.row, col: e.col, rows: e.rows, cols: e.cols, inMs: e.showAt - Date.now(), hold: e.hold, wallName: e.wallName };
      }
      return null;
    },
    heartbeatMs: 20000,
  });
}
