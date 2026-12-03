import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EventLanding } from "@/components/public/event-landing";
import { PRODUCT_NAME, ProductLanding } from "@/components/public/product-landing";
import { homeEvent, isProductHostRequest } from "@/lib/events";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

const PRODUCT_DESCRIPTION = "A live photo wall for events. Guests share photos from their phones, and they appear on the big screen.";

export async function generateMetadata(): Promise<Metadata> {
  if (await isProductHostRequest()) {
    return {
      title: { absolute: `${PRODUCT_NAME} · Live photo wall for events` },
      description: PRODUCT_DESCRIPTION,
      robots: { index: true, follow: true },
      openGraph: { title: PRODUCT_NAME, description: PRODUCT_DESCRIPTION, type: "website" },
    };
  }
  const ev = await homeEvent();
  if (!ev) return { title: { absolute: "Live Photo Wall" } };
  const { event } = await getSettings(ev.id, ["event"]);
  return { title: { absolute: event.name } };
}

/**
 * On the app's own domain: the product page. On any other domain pointed at this app (an event's own
 * address, an older one): the home event's page, or sign-in when it isn't published.
 */
export default async function Landing() {
  if (await isProductHostRequest()) {
    return <ProductLanding contactEmail={process.env.CONTACT_EMAIL?.trim() || null} />;
  }
  const ev = await homeEvent();
  if (!ev) redirect("/sign-in");
  const { landing } = await getSettings(ev.id, ["landing"]);
  if (!landing.published) redirect("/sign-in");
  return <EventLanding eventId={ev.id} base="" />;
}
