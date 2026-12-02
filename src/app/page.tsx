import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EventLanding } from "@/components/public/event-landing";
import { homeEvent } from "@/lib/events";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const ev = await homeEvent();
  if (!ev) return { title: { absolute: "Live Photo Wall" } };
  const { event } = await getSettings(ev.id, ["event"]);
  return { title: { absolute: event.name } };
}

/** The home event's page at the root of the domain. Unpublished (or no event yet): straight to sign-in. */
export default async function Landing() {
  const ev = await homeEvent();
  if (!ev) redirect("/sign-in");
  const { landing } = await getSettings(ev.id, ["landing"]);
  if (!landing.published) redirect("/sign-in");
  return <EventLanding eventId={ev.id} base="" />;
}
