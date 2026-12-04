import type { Metadata } from "next";
import { ContactLine, LegalPage } from "@/components/public/legal-page";
import { PRODUCT_NAME } from "@/components/public/product-landing";
import { UMAMI_WEBSITE_ID } from "@/components/umami";
import { POSTHOG_KEY } from "@/lib/posthog-config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: `Privacy · ${PRODUCT_NAME}` }, robots: { index: true, follow: true } };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy" updated="December 3, 2026">
      <p>
        {PRODUCT_NAME} runs live photo walls for events. This page explains what we collect, why, and how long we keep it. We keep it short and
        collect as little as we can.
      </p>

      <h2>If you share a photo as a guest</h2>
      <ul>
        <li>The photo you upload, the name you type and your caption, if you add one.</li>
        <li>
          The date the photo was taken and the camera model, read from the photo. We remove everything else in the photo&apos;s metadata, including
          its location, before anything is stored.
        </li>
        <li>A small cookie that remembers you on that event&apos;s guest page, so you can see your own photos. It lasts up to 120 days.</li>
      </ul>
      <p>
        The event&apos;s hosts see your photo, name and caption, and decide whether it appears on the wall. Photos they approve can show on the big
        screen, in the event&apos;s gallery, and in the video of the wall made after the event. Other guests can see approved photos with your name
        and caption.
      </p>

      <h2>If you host an event</h2>
      <ul>
        <li>Your name, email address and password. Passwords are stored hashed, never in plain text.</li>
        <li>The event settings, designs, fonts and images you upload, and photos you add yourself.</li>
        <li>A sign-in cookie that keeps you signed in.</li>
      </ul>

      <h2>How long we keep it</h2>
      <p>
        Guest photos are deleted automatically a set number of days after the event ends. The host chooses the number, and it is 30 days unless they
        change it. Hosts can also take a photo down at any time. Host accounts stay until the event is deleted or you ask us to remove
        them.
      </p>

      <h2>What we don&apos;t do</h2>
      <ul>
        <li>We don&apos;t sell your data or use it for advertising.</li>
        {UMAMI_WEBSITE_ID || POSTHOG_KEY ? (
          <li>
            We don&apos;t use tracking cookies. We count page visits
            {POSTHOG_KEY ? " and a few simple actions, like a photo being sent or an event finishing setup," : ""} with {analyticsTools()}. {UMAMI_WEBSITE_ID && POSTHOG_KEY ? "Both see" : "It sees"} which pages are opened and broad details
            like country, browser and device type. No cookies are set, no names, photos or captions are sent, nothing follows you across
            sites, and we never record your screen.
            The big-screen wall isn&apos;t counted, and visits from browsers with &quot;Do Not Track&quot; turned on aren&apos;t counted
            either.
          </li>
        ) : (
          <li>We don&apos;t use analytics or tracking cookies.</li>
        )}
      </ul>

      <h2>Where it is stored</h2>
      <p>
        The app, its database and photo storage run on a cloud hosting provider. They store the data for us and don&apos;t use it for anything else.
      </p>

      <h2>Your choices</h2>
      <p>
        You can ask the event&apos;s host, or us, to take down or delete a photo you shared, or to delete your host account. We&apos;ll do it as soon
        as we can.
      </p>

      <h2>Contact</h2>
      <ContactLine />
    </LegalPage>
  );
}

function analyticsTools() {
  if (UMAMI_WEBSITE_ID && POSTHOG_KEY) return "Umami and PostHog, two privacy-friendly analytics tools";
  if (POSTHOG_KEY) return "PostHog, a privacy-friendly analytics tool";
  return "Umami, a privacy-friendly analytics tool";
}
