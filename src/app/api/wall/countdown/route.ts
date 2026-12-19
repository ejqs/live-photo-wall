import { z } from "zod";
import { bumpManifest, updateSetting } from "@/lib/settings";
import { wallFromRequest } from "@/lib/wall-auth";

export const dynamic = "force-dynamic";

const Body = z.union([
  z.object({ layerId: z.string().min(1).max(40), mode: z.enum(["auto", "show", "hide"]) }),
  /** a timer countdown: start (or restart) it now on every wall, or stop and reset it */
  z.object({ layerId: z.string().min(1).max(40), timer: z.enum(["start", "stop"]) }),
]);

/**
 * Show or hide a countdown on every wall right now, from the stats screen. "auto" hands it back
 * to the countdown's own timing. Saved, so a wall that reloads or reconnects keeps it.
 *
 * A timer countdown (e.g. 5 minutes, not to a set time) is started here instead. The start time is
 * the server's clock, which every wall follows, so all walls count the same second.
 */
export async function POST(request: Request) {
  const wall = await wallFromRequest(request);
  if (!wall) return Response.json({ error: "Unknown wall key" }, { status: 404 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  const body = parsed.data;
  const { layerId } = body;
  const startedAt = new Date().toISOString();
  await updateSetting(wall.eventId, "live", (cur) => {
    const countdowns = { ...cur.countdowns };
    const timers = { ...cur.timers };
    if ("timer" in body) {
      // starting hands it back to its own timing, so a "Hide" pressed earlier doesn't swallow it
      delete countdowns[layerId];
      if (body.timer === "start") timers[layerId] = startedAt;
      else delete timers[layerId];
    } else if (body.mode === "auto") delete countdowns[layerId];
    else countdowns[layerId] = body.mode;
    return { ...cur, countdowns, timers };
  });
  await bumpManifest(wall.eventId);
  return Response.json({ ok: true, startedAt: "timer" in body && body.timer === "start" ? startedAt : null });
}
