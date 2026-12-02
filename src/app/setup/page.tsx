import type { Metadata } from "next";
import { SetupWizard } from "@/components/setup/setup-wizard";
import { wallList } from "@/lib/admin-data";
import { appUrl } from "@/lib/env";
import { eventById, eventPageUrl } from "@/lib/events";
import { guestLinkUrl } from "@/lib/guest";
import { requirePage } from "@/lib/session";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Set up your photo wall" };
export const dynamic = "force-dynamic";

/** First-run onboarding for a new host. The admin layout sends owners here until it's finished. */
export default async function SetupPage() {
  const me = await requirePage("owner");
  const [s, walls, link, ev, page] = await Promise.all([
    getSettings(me.eventId, ["event", "guest", "design", "playlist", "landing", "motion"]),
    wallList(me.eventId),
    guestLinkUrl(me.eventId),
    eventById(me.eventId),
    eventPageUrl(me.eventId),
  ]);
  const subtitle = s.design.published.layers.find((l) => l.id === "subtitle");
  return (
    <main className="flex min-h-dvh justify-center bg-muted/40 px-4 py-8 md:py-14">
      <SetupWizard
        firstName={me.name.split(" ")[0]}
        appUrl={appUrl()}
        publicPage={page}
        guestLink={link}
        event={{ name: s.event.name === "Your Event" ? ev?.name ?? "" : s.event.name, endsAt: s.event.endsAt }}
        tagline={subtitle?.type === "text" && subtitle.text !== "your tagline goes here" ? subtitle.text : ""}
        guest={{ headline: s.guest.headline, intro: s.guest.intro }}
        grid={{ cols: s.motion.sliders.cols, rows: s.motion.sliders.rows }}
        rules={{
          review: !s.guest.autoApprove,
          captionRequired: s.guest.captionRequired,
          perGuest: s.guest.perGuest,
          camera: s.guest.camera,
          library: s.guest.library,
          countdown: s.guest.countdown,
          gallery: s.guest.gallery,
          order: s.playlist.order,
          retentionDays: s.event.retentionDays,
          publicPage: s.landing.published,
        }}
        walls={walls.map((w) => ({ id: w.id, name: w.name, key: w.key }))}
      />
    </main>
  );
}
