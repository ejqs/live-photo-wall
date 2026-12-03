import type { CSSProperties } from "react";
import localFont from "next/font/local";
import Link from "next/link";
import { ArrowRightIcon, ImagesIcon, MailIcon, MonitorPlayIcon, PaletteIcon, QrCodeIcon, ShieldCheckIcon, SparklesIcon, WifiOffIcon, type LucideIcon } from "lucide-react";

/** Allo by Josh Puckett, SIL Open Font License 1.1 (see src/app/fonts/allo/OFL.txt). Loaded on this page only. */
const allo = localFont({
  src: "../../app/fonts/allo/AlloVariableFriendly.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-allo",
});

export const PRODUCT_NAME = "Moving Pictures";

type Feature = { title: string; body: string; icon: LucideIcon; tint: string; ink: string };

const FEATURES: Feature[] = [
  {
    title: "Guests share from their phones",
    body: "Guests scan a QR code on the screen or on table cards and add a photo with their name and a caption. No app to install.",
    icon: QrCodeIcon,
    tint: "#ffe8df",
    ink: "#c2410c",
  },
  {
    title: "Photos appear on the big screen",
    body: "New photos glide onto a live wall within seconds. Pick a grid or the falling photos style, and set the pace.",
    icon: MonitorPlayIcon,
    tint: "#e3ecff",
    ink: "#1d4ed8",
  },
  {
    title: "You decide what shows",
    body: "Approve each photo before it appears, or let them through automatically. Take a photo down at any time.",
    icon: ShieldCheckIcon,
    tint: "#dcf5e7",
    ink: "#15803d",
  },
  {
    title: "Make the wall your own",
    body: "Start from a ready-made look, then add your own text, logos and background photos. The wall fits any screen, from a TV to an LED wall.",
    icon: PaletteIcon,
    tint: "#f3e5ff",
    ink: "#7e22ce",
  },
  {
    title: "Keeps going if the Wi-Fi drops",
    body: "The wall keeps photos on the device, so it carries on playing through a dropped connection.",
    icon: WifiOffIcon,
    tint: "#fff3c4",
    ink: "#a16207",
  },
  {
    title: "Keep everything afterwards",
    body: "Guests browse every photo in a shared gallery. After the event, download all the originals and a video of the wall.",
    icon: ImagesIcon,
    tint: "#ffe2ec",
    ink: "#be185d",
  },
];

/** Soft color pairs standing in for photos on the hero wall. `b` is the photo that glides in; no `b` means the tile stays put. */
const TILES: { a: string; b?: string; delay?: number }[] = [
  { a: "linear-gradient(135deg,#fdba74,#fb7185)" },
  { a: "linear-gradient(135deg,#93c5fd,#a78bfa)", b: "linear-gradient(135deg,#fde68a,#fb923c)", delay: 0.5 },
  { a: "linear-gradient(135deg,#86efac,#2dd4bf)" },
  { a: "linear-gradient(135deg,#f9a8d4,#c084fc)" },
  { a: "linear-gradient(135deg,#fde68a,#fdba74)", b: "linear-gradient(135deg,#7dd3fc,#818cf8)", delay: 6.5 },
  { a: "linear-gradient(135deg,#a5b4fc,#67e8f9)" },
  { a: "linear-gradient(135deg,#fca5a5,#fdba74)", b: "linear-gradient(135deg,#c4b5fd,#f0abfc)", delay: 3.5 },
  { a: "linear-gradient(135deg,#5eead4,#93c5fd)" },
  { a: "linear-gradient(135deg,#fef08a,#86efac)" },
  { a: "linear-gradient(135deg,#c4b5fd,#f9a8d4)", b: "linear-gradient(135deg,#fdba74,#fde047)", delay: 2 },
  { a: "linear-gradient(135deg,#7dd3fc,#5eead4)" },
  { a: "linear-gradient(135deg,#fdba74,#f472b6)" },
  { a: "linear-gradient(135deg,#bef264,#5eead4)" },
  { a: "linear-gradient(135deg,#f0abfc,#a5b4fc)" },
  { a: "linear-gradient(135deg,#fda4af,#fcd34d)" },
  { a: "linear-gradient(135deg,#93c5fd,#86efac)", b: "linear-gradient(135deg,#fb7185,#f0abfc)", delay: 5 },
  { a: "linear-gradient(135deg,#fcd34d,#fb923c)" },
  { a: "linear-gradient(135deg,#a78bfa,#60a5fa)", b: "linear-gradient(135deg,#86efac,#fde68a)", delay: 8 },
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
    <div className={`${allo.variable} min-h-dvh bg-[#fcfcfc] text-zinc-900`} style={{ fontFamily: "var(--font-allo), ui-sans-serif, system-ui, sans-serif" }}>
      <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-5">
        <header className="flex items-center justify-between py-6">
          <span className="flex items-center gap-2 font-semibold">
            <span aria-hidden="true" className="size-2.5 rounded-full bg-[#f2542d]" />
            {PRODUCT_NAME}
          </span>
          <Link href="/sign-in" className="rounded-full px-3 py-2 text-sm text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900">
            Host sign in
          </Link>
        </header>

        <section className="grid items-center gap-12 py-14 sm:py-20 md:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="mp-rise inline-flex items-center gap-1.5 rounded-full bg-[#ffe8df] px-3 py-1 text-sm font-medium text-[#b23a1c]" style={rise(0)}>
              <SparklesIcon aria-hidden="true" className="size-4" />
              Live photo wall for events
            </p>
            <h1 className="mp-rise mt-5 text-5xl leading-[1.02] font-[750] tracking-tight sm:text-7xl" style={rise(80)}>
              {PRODUCT_NAME}
            </h1>
            <p className="mp-rise mt-5 max-w-xl text-lg text-zinc-600 sm:text-xl" style={rise(160)}>
              Guests share photos from their phones, and they appear on the big screen as the night goes on.
            </p>
            <div className="mp-rise mt-8 flex flex-wrap gap-3" style={rise(240)}>
              <a
                href="#contact"
                className="inline-flex items-center gap-2 rounded-full bg-zinc-900 px-5 py-3 font-medium text-white transition-colors hover:bg-zinc-700"
              >
                Get in touch
                <ArrowRightIcon aria-hidden="true" className="size-4" />
              </a>
              <a href="#features" className="inline-flex items-center rounded-full px-5 py-3 font-medium text-zinc-700 transition-colors hover:bg-zinc-100">
                See features
              </a>
            </div>
          </div>
          <div className="mp-rise" style={rise(200)}>
            <MiniWall />
          </div>
        </section>

        <section aria-labelledby="features" className="py-12">
          <h2 id="features" className="scroll-mt-6 text-sm font-semibold tracking-wider text-zinc-500 uppercase">
            Features
          </h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <li key={f.title} className="mp-rise mp-card rounded-2xl border border-zinc-200 bg-white p-5" style={rise(300 + i * 60)}>
                <span className="inline-flex size-10 items-center justify-center rounded-xl" style={{ background: f.tint, color: f.ink }}>
                  <f.icon aria-hidden="true" className="size-5" />
                </span>
                <h3 className="mt-4 font-semibold">{f.title}</h3>
                <p className="mt-1 text-zinc-600">{f.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="contact" className="py-12">
          <div className="rounded-3xl bg-[#fff1eb] p-6 sm:p-10">
            <h2 id="contact" className="scroll-mt-6 text-sm font-semibold tracking-wider text-[#b23a1c] uppercase">
              Contact us
            </h2>
            <p className="mt-3 max-w-2xl text-xl text-zinc-800 sm:text-2xl">Planning an event and want a photo wall? Get in touch and we&apos;ll set one up for you.</p>
            {contactEmail ? (
              <a
                href={`mailto:${contactEmail}`}
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#c2410c] px-5 py-3 font-medium text-white transition-colors hover:bg-[#9a3412]"
              >
                <MailIcon aria-hidden="true" className="size-4" />
                {contactEmail}
              </a>
            ) : null}
          </div>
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
    </div>
  );
}
