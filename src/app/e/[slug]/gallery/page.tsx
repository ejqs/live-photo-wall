import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicGallery } from "@/components/public/public-gallery";
import { eventBySlug } from "@/lib/events";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Everyone's photos" };

export default async function EventGallery({ params }: PageProps<"/e/[slug]/gallery">) {
  const ev = await eventBySlug((await params).slug);
  if (!ev) notFound();
  return <PublicGallery eventId={ev.id} slug={ev.slug} base={`/e/${ev.slug}`} />;
}
