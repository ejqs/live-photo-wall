import Link from "next/link";

export const PRODUCT_NAME = "Moving Pictures";

const FEATURES: { title: string; body: string }[] = [
  {
    title: "Guests share from their phones",
    body: "Guests scan a QR code on the screen or on table cards and add a photo with their name and a caption. No app to install.",
  },
  {
    title: "Photos appear on the big screen",
    body: "New photos glide onto a live wall within seconds. Pick a grid or the falling photos style, and set the pace.",
  },
  {
    title: "You decide what shows",
    body: "Approve each photo before it appears, or let them through automatically. Take a photo down at any time.",
  },
  {
    title: "Make the wall your own",
    body: "Start from a ready-made look, then add your own text, logos and background photos. The wall fits any screen, from a TV to an LED wall.",
  },
  {
    title: "Keeps going if the Wi-Fi drops",
    body: "The wall keeps photos on the device, so it carries on playing through a dropped connection.",
  },
  {
    title: "Keep everything afterwards",
    body: "Guests browse every photo in a shared gallery. After the event, download all the originals and a video of the wall.",
  },
];

/** The product page shown at the root of the app's own domain. Plain on purpose: what it is, what it does, how to reach us. */
export function ProductLanding({ contactEmail }: { contactEmail: string | null }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col px-5 text-zinc-900">
      <header className="flex items-center justify-end py-6">
        <Link href="/sign-in" className="text-sm text-zinc-600 underline-offset-4 hover:text-zinc-900 hover:underline">
          Host sign in
        </Link>
      </header>

      <section className="py-16 sm:py-24">
        <h1 className="font-[family-name:var(--font-display)] text-5xl leading-none tracking-wide uppercase sm:text-7xl">{PRODUCT_NAME}</h1>
        <p className="mt-6 max-w-2xl text-lg text-zinc-600 sm:text-xl">
          A live photo wall for your event. Guests share photos from their phones, and they appear on the big screen as the night goes on.
        </p>
      </section>

      <section aria-labelledby="features" className="border-t border-zinc-200 py-12">
        <h2 id="features" className="text-sm font-semibold tracking-wider text-zinc-500 uppercase">
          Features
        </h2>
        <ul className="mt-6 grid gap-x-10 gap-y-8 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <li key={f.title}>
              <h3 className="font-semibold">{f.title}</h3>
              <p className="mt-1 text-zinc-600">{f.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="contact" className="border-t border-zinc-200 py-12">
        <h2 id="contact" className="text-sm font-semibold tracking-wider text-zinc-500 uppercase">
          Contact us
        </h2>
        <p className="mt-4 max-w-2xl text-zinc-600">
          Planning an event and want a photo wall? Get in touch and we&apos;ll set one up for you.
        </p>
        {contactEmail ? (
          <a
            href={`mailto:${contactEmail}`}
            className="mt-4 inline-block text-lg font-semibold underline underline-offset-4 hover:text-zinc-600"
          >
            {contactEmail}
          </a>
        ) : null}
      </section>

      <footer className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 py-6 text-sm text-zinc-500">
        <span>
          © {new Date().getFullYear()} {PRODUCT_NAME}
        </span>
        <Link href="/sign-in" className="hover:text-zinc-900">
          Host sign in
        </Link>
      </footer>
    </main>
  );
}
