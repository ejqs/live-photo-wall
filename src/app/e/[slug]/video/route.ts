import { eventBySlug } from "@/lib/events";
import { videoResponse } from "@/lib/video-response";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, ctx: RouteContext<"/e/[slug]/video">) {
  return videoResponse((await eventBySlug((await ctx.params).slug))?.id);
}
