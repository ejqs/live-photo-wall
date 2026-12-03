import Link from "next/link";
import { allo, PRODUCT_NAME } from "./product-landing";

/** Shared frame for the Terms and Privacy pages: same calm look as the product page. */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div className={`${allo.variable} min-h-dvh bg-[#fbfaf8] text-[#2f2e2b]`} style={{ fontFamily: "var(--font-allo), ui-sans-serif, system-ui, sans-serif" }}>
      <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-5">
        <header className="py-5">
          <Link href="/" className="font-semibold">
            {PRODUCT_NAME}
          </Link>
        </header>
        <article className="py-12 [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:mt-1 [&_p]:mt-3 [&_p]:text-[#4a4844] [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:text-[#4a4844]">
          <h1 className="text-4xl font-[750] tracking-tight sm:text-5xl">{title}</h1>
          <p className="!mt-3 text-sm !text-[#8b8a86]">Last updated {updated}</p>
          {children}
        </article>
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

/** The contact line both pages end with. */
export function ContactLine() {
  const email = process.env.CONTACT_EMAIL?.trim();
  return email ? (
    <p>
      Questions? Email <a href={`mailto:${email}`}>{email}</a>.
    </p>
  ) : (
    <p>Questions? Ask the host of your event, who can reach us.</p>
  );
}
