import type { Metadata } from "next";
import { recapData } from "@/lib/recap";
import { requirePage } from "@/lib/session";
import { RecapFullscreen } from "./recap-fullscreen";

export const metadata: Metadata = { title: "Recap" };
export const dynamic = "force-dynamic";

/** The saved recap, full screen, for the computer connected to the screen and the speakers. */
export default async function RecapPlayerPage() {
  const me = await requirePage("admin");
  return <RecapFullscreen data={await recapData(me.eventId)} />;
}
