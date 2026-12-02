import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicGallery } from "@/components/public/public-gallery";
import { homeEvent } from "@/lib/events";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Everyone's photos" };

/** The home event's public gallery. */
export default async function HomeGallery() {
  const ev = await homeEvent();
  if (!ev) notFound();
  return <PublicGallery eventId={ev.id} slug={ev.slug} base="" />;
}
