import Link from "next/link";
import { Button } from "@/components/ui/button";
import { currentLinkSlug } from "@/lib/guest";
import { galleryItems } from "@/lib/guest-photos";
import { latestVideo } from "@/lib/landing";
import { getSettings } from "@/lib/settings";
import { serverNow } from "@/lib/time";

/**
 * An event's public page. `base` is where its gallery and video live: "" for the home event at the
 * root of the domain, "/e/<slug>" for every other event. The caller checks that it is published.
 */
export async function EventLanding({ eventId, base }: { eventId: string; base: string }) {
  const s = await getSettings(eventId, ["event", "landing", "guest"]);
  const ended = !!s.event.endsAt && new Date(s.event.endsAt).getTime() < serverNow();
  const [items, slug, video] = await Promise.all([
    s.landing.liveStrip || s.landing.galleryLink ? galleryItems(eventId) : Promise.resolve([]),
    currentLinkSlug(eventId),
    ended && s.landing.showVideo ? latestVideo(eventId) : Promise.resolve(null),
  ]);
  const strip = items.slice(0, 18);
  const showStrip = s.landing.liveStrip && strip.length > 0;
  // The gallery link sits under the photo strip, so people see some photos first. Without a strip it stays up top.
  const galleryButton = s.landing.galleryLink && items.length > 0 && (
    <Button asChild size="lg" variant="outline" className="border-zinc-700 bg-transparent text-white hover:bg-zinc-900 hover:text-white">
      <Link href={`${base}/gallery`}>{items.length === 1 ? "See the photo" : `See all ${items.length} photos`}</Link>
    </Button>
  );
  return (
    <main className="flex min-h-dvh flex-col items-center bg-zinc-950 text-white">
      <section className="flex w-full max-w-3xl flex-col items-center gap-6 px-5 pt-16 pb-10 text-center">
        <h1 className="font-[family-name:var(--font-display)] text-5xl leading-none tracking-wide uppercase sm:text-7xl">{s.event.name}</h1>
        <p className="max-w-xl text-lg text-zinc-300">{ended ? s.landing.introAfter : s.landing.introDuring}</p>
        {(s.guest.open || (galleryButton && !showStrip)) && (
          <div className="flex flex-wrap justify-center gap-3">
            {s.guest.open && (
              <Button asChild size="lg" className="bg-white text-zinc-950 hover:bg-zinc-200">
                <Link href={`/u/${slug}`}>Add your photo</Link>
              </Button>
            )}
            {!showStrip && galleryButton}
          </div>
        )}
      </section>
      {video && (
        <section className="w-full max-w-5xl px-5 pb-10">
          <video src={`${base}/video`} controls playsInline preload="metadata" className="w-full rounded-lg bg-black" />
        </section>
      )}
      {showStrip && (
        <section aria-label="Recent photos" className="flex w-full max-w-5xl flex-col items-center gap-8 px-5 pb-16">
          <div className="grid w-full grid-cols-3 gap-1.5 sm:grid-cols-6">
            {strip.map((p) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={p.id} src={p.thumb} alt={p.caption ?? ""} className="aspect-square w-full rounded object-cover" loading="lazy" />
            ))}
          </div>
          {galleryButton}
        </section>
      )}
      <footer className="mt-auto pb-6 text-xs text-zinc-500">
        <Link href="/sign-in" className="hover:text-zinc-300">
          Hosts
        </Link>
      </footer>
    </main>
  );
}
