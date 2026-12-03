import type { Metadata } from "next";
import { ContactLine, LegalPage } from "@/components/public/legal-page";
import { PRODUCT_NAME } from "@/components/public/product-landing";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: `Terms · ${PRODUCT_NAME}` }, robots: { index: true, follow: true } };

export default function TermsPage() {
  return (
    <LegalPage title="Terms" updated="December 3, 2026">
      <p>
        These terms apply to anyone who uses {PRODUCT_NAME}, whether you share a photo at an event or host one. By using it, you agree to them.
      </p>

      <h2>Sharing photos</h2>
      <ul>
        <li>Only share photos you took or have the right to share.</li>
        <li>Don&apos;t share anything illegal, hateful, sexual or meant to hurt someone, or photos of people who wouldn&apos;t want them shown.</li>
        <li>You keep the rights to your photos. You let the event&apos;s hosts and us show them on the wall, in the event gallery and in the video of the wall, and keep them for as long as the event&apos;s settings say.</li>
        <li>Hosts decide what appears and can take any photo down.</li>
      </ul>

      <h2>Hosting an event</h2>
      <ul>
        <li>Accounts are by invitation. Keep your password to yourself and tell us if you think someone else has used it.</li>
        <li>You are responsible for what your event shows, including the photos you approve and the text, logos and images you add.</li>
        <li>Let your guests know their photos may appear on a screen in front of others.</li>
        <li>Download anything you want to keep before the event&apos;s photos are deleted.</li>
      </ul>

      <h2>The service</h2>
      <p>
        We work hard to keep the wall running, but we can&apos;t promise it will always be available or free of errors, and we provide it as it is. We
        may change or stop features, and we may switch off an event or account that breaks these terms.
      </p>
      <p>
        As far as the law allows, we are not liable for indirect losses, or for losses from photos or content that guests or hosts share.
      </p>

      <h2>Changes</h2>
      <p>If we change these terms, we&apos;ll update this page and the date at the top.</p>

      <h2>Contact</h2>
      <ContactLine />
    </LegalPage>
  );
}
