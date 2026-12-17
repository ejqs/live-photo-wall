import { z } from "zod";
import { bumpManifest, updateSetting } from "@/lib/settings";
import { wallFromRequest } from "@/lib/wall-auth";

export const dynamic = "force-dynamic";

const Body = z.object({ layerId: z.string().min(1).max(40), mode: z.enum(["auto", "show", "hide"]) });

/**
 * Show or hide a countdown on every wall right now, from the stats screen. "auto" hands it back
 * to the countdown's own timing. Saved, so a wall that reloads or reconnects keeps it.
 */
export async function POST(request: Request) {
  const wall = await wallFromRequest(request);
  if (!wall) return Response.json({ error: "Unknown wall key" }, { status: 404 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  const { layerId, mode } = parsed.data;
  await updateSetting(wall.eventId, "live", (cur) => {
    const countdowns = { ...cur.countdowns };
    if (mode === "auto") delete countdowns[layerId];
    else countdowns[layerId] = mode;
    return { ...cur, countdowns };
  });
  await bumpManifest(wall.eventId);
  return Response.json({ ok: true });
}
