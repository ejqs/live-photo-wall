import type { CSSProperties } from "react";
import localFont from "next/font/local";
import Link from "next/link";
import { HeroDemo, HeroSteps } from "@/components/public/hero-demo";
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

const rise = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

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

        <section className="grid items-center gap-x-12 gap-y-12 pt-12 pb-10 text-center sm:pt-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] lg:gap-x-10 lg:pt-16 lg:text-left xl:-mr-20">
          <div className="flex flex-col items-center lg:items-start">
            <h1 className="mp-rise max-w-3xl text-5xl leading-[1.04] font-[750] tracking-tight sm:text-7xl lg:text-6xl" style={rise(0)}>
              Your guests&apos; photos, live on the big screen.
            </h1>
            <p className="mp-rise mt-6 max-w-xl text-lg text-[#6b6a66] sm:text-xl" style={rise(100)}>
              {PRODUCT_NAME} is a live photo wall for events. Guests scan a code, share a photo from their phone, and it appears on the screen in seconds.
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
          </div>
          <div className="mp-rise mx-auto w-full max-w-3xl" style={rise(300)}>
            <HeroDemo />
          </div>
        </section>

        <section aria-labelledby="how" className="mp-rise pb-16 sm:pb-24 lg:pt-6" style={rise(400)}>
          <h2 id="how" className="sr-only">
            How it works
          </h2>
          <HeroSteps />
        </section>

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
