import { z } from "zod";
import { HttpError } from "@/lib/session";
import { recapData, setRecapLive } from "@/lib/recap";
import { wallFromRequest } from "@/lib/wall-auth";

export const dynamic = "force-dynamic";

/** The recap a wall plays when the hosts press Play (photos, text, music). */
export async function GET(request: Request) {
  const wall = await wallFromRequest(request);
  if (!wall) return Response.json({ error: "Unknown wall key" }, { status: 404 });
  return Response.json(await recapData(wall.eventId), { headers: { "Cache-Control": "no-store" } });
}

const Body = z.object({ action: z.enum(["play", "stop"]) });

/** Play the recap on every wall now (after a short lead so walls can load it), or stop it. From the stats screen. */
export async function POST(request: Request) {
  const wall = await wallFromRequest(request);
  if (!wall) return Response.json({ error: "Unknown wall key" }, { status: 404 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  try {
    const live = await setRecapLive(wall.eventId, parsed.data.action === "play");
    return Response.json({ ok: true, live });
  } catch (e) {
    if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
