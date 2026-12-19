import { z } from "zod";
import { setPubmatLive } from "@/lib/pubmat";
import { HttpError } from "@/lib/session";
import { wallFromRequest } from "@/lib/wall-auth";

export const dynamic = "force-dynamic";

const Body = z.object({ action: z.enum(["show", "hide"]) });

/** Switch every wall to the event's pubmat, or back to the photos. From the stats screen. */
export async function POST(request: Request) {
  const wall = await wallFromRequest(request);
  if (!wall) return Response.json({ error: "Unknown wall key" }, { status: 404 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  try {
    const live = await setPubmatLive(wall.eventId, parsed.data.action === "show");
    return Response.json({ ok: true, live });
  } catch (e) {
    if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
