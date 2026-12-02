import { homeEvent } from "@/lib/events";
import { videoResponse } from "@/lib/video-response";

export const dynamic = "force-dynamic";

/** The home event's wall video. */
export async function GET() {
  return videoResponse((await homeEvent())?.id);
}
