import type { CSSProperties } from "react";
import localFont from "next/font/local";
import Link from "next/link";
import { ArrowRightIcon, ImagesIcon, MailIcon, MonitorPlayIcon, PaletteIcon, QrCodeIcon, ShieldCheckIcon, WifiOffIcon, type LucideIcon } from "lucide-react";

/** Allo by Josh Puckett, SIL Open Font License 1.1 (see src/app/fonts/allo/OFL.txt). Loaded on this page only. */
export const allo = localFont({
  src: "../../app/fonts/allo/AlloVariableFriendly.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-allo",
});

export const PRODUCT_NAME = "Moving Pictures";

type Feature = { title: string; body: string; icon: LucideIcon };

const FEATURES: Feature[] = [
  {
    title: "Guests share from their phones",
    body: "Guests scan a QR code on the screen or on table cards and add a photo with their name and a caption. No app to install.",
    icon: QrCodeIcon,
  },
  {
    title: "Photos appear on the big screen",
    body: "New photos glide onto a live wall within seconds. Pick a grid or the falling photos style, and set the pace.",
    icon: MonitorPlayIcon,
  },
  {
    title: "You decide what shows",
    body: "Approve each photo before it appears, or let them through automatically. Take a photo down at any time.",
    icon: ShieldCheckIcon,
  },
  {
    title: "Make the wall your own",
    body: "Start from a ready-made look, then add your own text, logos and background photos. The wall fits any screen, from a TV to an LED wall.",
    icon: PaletteIcon,
  },
  {
    title: "Keeps going if the Wi-Fi drops",
    body: "The wall keeps photos on the device, so it carries on playing through a dropped connection.",
    icon: WifiOffIcon,
  },
  {
    title: "Keep everything afterwards",
    body: "Guests browse every photo in a shared gallery. After the event, download all the originals and a video of the wall.",
    icon: ImagesIcon,
  },
];

/** Soft color pairs standing in for photos on the hero wall. `b` is the photo that glides in; no `b` means the tile stays put. */
const TILES: { a: string; b?: string; delay?: number }[] = [
  { a: "linear-gradient(160deg,#e9e4da,#b3c0ad)" },
  { a: "linear-gradient(160deg,#d9e0d5,#c9bfae)", b: "linear-gradient(160deg,#cdb8ac,#dcd8e4)", delay: 0.5 },
  { a: "linear-gradient(160deg,#d8dee6,#bcb5ca)" },
  { a: "linear-gradient(160deg,#e6dcd6,#d6c9a3)" },
  { a: "linear-gradient(160deg,#ece6d4,#cdb8ac)", b: "linear-gradient(160deg,#c9bfae,#dcd8e4)", delay: 6.5 },
  { a: "linear-gradient(160deg,#dcd8e4,#b2bfcd)" },
  { a: "linear-gradient(160deg,#d8dee6,#d6c9a3)", b: "linear-gradient(160deg,#cdb8ac,#e6dcd6)", delay: 3.5 },
  { a: "linear-gradient(160deg,#e6dcd6,#cdb8ac)" },
  { a: "linear-gradient(160deg,#ece6d4,#b2bfcd)" },
  { a: "linear-gradient(160deg,#dcd8e4,#b3c0ad)", b: "linear-gradient(160deg,#c9bfae,#e6dcd6)", delay: 2 },
  { a: "linear-gradient(160deg,#e9e4da,#c9bfae)" },
  { a: "linear-gradient(160deg,#d9e0d5,#bcb5ca)" },
  { a: "linear-gradient(160deg,#ece6d4,#b3c0ad)" },
  { a: "linear-gradient(160deg,#dcd8e4,#c9bfae)" },
  { a: "linear-gradient(160deg,#e9e4da,#bcb5ca)" },
  { a: "linear-gradient(160deg,#d9e0d5,#d6c9a3)", b: "linear-gradient(160deg,#b3c0ad,#e6dcd6)", delay: 5 },
  { a: "linear-gradient(160deg,#d8dee6,#cdb8ac)" },
  { a: "linear-gradient(160deg,#e6dcd6,#b2bfcd)", b: "linear-gradient(160deg,#cdb8ac,#d9e0d5)", delay: 8 },
];

const rise = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

function MiniWall() {
  return (
    <div aria-hidden="true" className="mp-float">
      <div className="mp-wall">
        {TILES.map((t, i) => (
          <div
            key={i}
            className={t.b ? "mp-tile" : "mp-tile mp-still"}
            style={{ "--a": t.a, "--b": t.b ?? t.a, "--delay": `${t.delay ?? 0}s` } as CSSProperties}
          />
        ))}
      </div>
    </div>
  );
}

/** The product page shown at the root of the app's own domain: what it is, what it does, how to reach us. */
export function ProductLanding({ contactEmail }: { contactEmail: string | null }) {
  return (
    <div className={`${allo.variable} min-h-dvh bg-[#fbfaf8] text-[#2f2e2b]`} style={{ fontFamily: "var(--font-allo), ui-sans-serif, system-ui, sans-serif" }}>
      <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-5">
        <header className="flex items-center justify-between py-5">
          <span className="font-semibold">{PRODUCT_NAME}</span>
          <Link href="/sign-in" className="rounded-md px-3 py-2 text-sm text-[#6b6a66] transition-colors hover:bg-[#efede9] hover:text-[#2f2e2b]">
            Host sign in
          </Link>
        </header>

        <section className="flex flex-col items-center pt-16 pb-10 text-center sm:pt-24">
          <h1 className="mp-rise max-w-3xl text-5xl leading-[1.04] font-[750] tracking-tight sm:text-7xl" style={rise(0)}>
            Your guests&apos; photos, live on the big screen.
          </h1>
          <p className="mp-rise mt-6 max-w-xl text-lg text-[#6b6a66] sm:text-xl" style={rise(100)}>
            {PRODUCT_NAME} is a live photo wall for events. Guests share from their phones, and the photos glide onto the screen as the night goes on.
          </p>
          <div className="mp-rise mt-8 flex flex-wrap justify-center gap-3" style={rise(200)}>
            <a href="#contact" className="inline-flex items-center gap-2 rounded-lg bg-[#2f2e2b] px-5 py-3 font-medium text-white transition-colors hover:bg-[#4a4844]">
              Get in touch
              <ArrowRightIcon aria-hidden="true" className="size-4" />
            </a>
            <a href="#features" className="inline-flex items-center rounded-lg px-5 py-3 font-medium text-[#6b6a66] transition-colors hover:bg-[#efede9] hover:text-[#2f2e2b]">
              See features
            </a>
          </div>
        </section>

        <div className="mp-rise mx-auto w-full max-w-3xl pb-16 sm:pb-24" style={rise(300)}>
          <MiniWall />
        </div>

        <section aria-labelledby="features" className="border-t border-[#e9e7e3] py-16">
          <h2 id="features" className="scroll-mt-6 text-3xl font-[700] tracking-tight sm:text-4xl">
            Everything the night needs.
          </h2>
          <ul className="mt-10 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <li key={f.title}>
                <f.icon aria-hidden="true" strokeWidth={1.75} className="size-6 text-[#8a6f5a]" />
                <h3 className="mt-3 font-semibold">{f.title}</h3>
                <p className="mt-1 text-[#6b6a66]">{f.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="contact" className="border-t border-[#e9e7e3] py-16 text-center">
          <h2 id="contact" className="scroll-mt-6 text-3xl font-[700] tracking-tight sm:text-4xl">
            Contact us
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-lg text-[#6b6a66]">Planning an event and want a photo wall? Get in touch and we&apos;ll set one up for you.</p>
          {contactEmail ? (
            <a
              href={`mailto:${contactEmail}`}
              className="mt-8 inline-flex items-center gap-2 rounded-lg bg-[#2f2e2b] px-5 py-3 font-medium text-white transition-colors hover:bg-[#4a4844]"
            >
              <MailIcon aria-hidden="true" className="size-4" />
              {contactEmail}
            </a>
          ) : null}
        </section>

        <footer className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[#e9e7e3] py-6 text-sm text-[#8b8a86]">
          <span>
            © {new Date().getFullYear()} {PRODUCT_NAME} · Made by ejqs
          </span>
          <nav aria-label="Legal" className="flex gap-4">
            <Link href="/terms" className="hover:text-[#2f2e2b]">
              Terms
            </Link>
            <Link href="/privacy" className="hover:text-[#2f2e2b]">
              Privacy
            </Link>
          </nav>
        </footer>
      </main>
    </div>
  );
}
