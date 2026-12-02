import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventLanding } from "@/components/public/event-landing";
import { eventBySlug } from "@/lib/events";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/e/[slug]">): Promise<Metadata> {
  const ev = await eventBySlug((await params).slug);
  if (!ev) return {};
  const { event } = await getSettings(ev.id, ["event"]);
  return { title: { absolute: event.name } };
}

/** An event's public page at /e/<slug>. */
export default async function EventPage({ params }: PageProps<"/e/[slug]">) {
  const { slug } = await params;
  const ev = await eventBySlug(slug);
  if (!ev) notFound();
  const { landing } = await getSettings(ev.id, ["landing"]);
  if (!landing.published) notFound();
  return <EventLanding eventId={ev.id} base={`/e/${ev.slug}`} />;
}
