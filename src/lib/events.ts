import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { events } from "@/db/schema";
import { appUrl } from "./env";
import { currentLinkSlug, publicBaseUrl } from "./guest";
import { HttpError } from "./session";
import { DEFAULTS, setSetting } from "./settings";

export type EventRow = typeof events.$inferSelect;

export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

/** "Maria's 30th!" -> "marias-30th" */
export function slugify(name: string) {
  return (
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40)
      .replace(/-+$/g, "") || "event"
  );
}

/** A switched-on event by its public slug. */
export async function eventBySlug(slug: string): Promise<EventRow | null> {
  if (!SLUG_RE.test(slug)) return null;
  return (await db.query.events.findFirst({ where: and(eq(events.slug, slug), isNull(events.disabledAt)) })) ?? null;
}

export async function eventById(id: string): Promise<EventRow | null> {
  return (await db.query.events.findFirst({ where: eq(events.id, id) })) ?? null;
}

/**
 * The event shown at the root of the domain ("/", "/gallery", "/video"): HOME_EVENT_SLUG if set,
 * otherwise the oldest event that is switched on.
 */
export async function homeEvent(): Promise<EventRow | null> {
  const slug = process.env.HOME_EVENT_SLUG?.trim();
  if (slug) return eventBySlug(slug);
  return (await db.query.events.findFirst({ where: isNull(events.disabledAt), orderBy: asc(events.createdAt) })) ?? null;
}

/**
 * Hosts that show the product page at "/" instead of the home event: the app's own host
 * (BETTER_AUTH_URL) plus any listed in PRODUCT_HOSTS. Every other host (an event's own domain, an
 * older address) keeps showing the home event at the root, so links shared before stay as they were.
 */
export function productHosts(): Set<string> {
  const list = [appUrl(), ...(process.env.PRODUCT_HOSTS ?? "").split(",")];
  const hosts = new Set<string>();
  for (const raw of list) {
    const v = raw.trim().toLowerCase();
    if (!v) continue;
    try {
      hosts.add(new URL(v.includes("://") ? v : `https://${v}`).host);
    } catch {
      // ignore a malformed entry
    }
  }
  return hosts;
}

/** Whether this request came in on a host that shows the product page at "/". */
export async function isProductHostRequest(): Promise<boolean> {
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim().toLowerCase();
  return !!host && productHosts().has(host);
}

/** A free slug based on `wanted` ("event", "event-2", ...). */
export async function freeSlug(wanted: string) {
  const base = slugify(wanted).slice(0, 36).replace(/-+$/g, "") || "event";
  for (let i = 1; i < 500; i++) {
    const s = i === 1 ? base : `${base}-${i}`;
    if (!(await db.query.events.findFirst({ where: eq(events.slug, s), columns: { id: true } }))) return s;
  }
  throw new HttpError(409, "Pick another address.");
}

/** Create a new, empty event with its own settings and guest link. */
export async function createEvent(input: { name: string; slug?: string | null; organizationId: string; by: string }): Promise<EventRow> {
  const name = input.name.trim().slice(0, 80);
  if (!name) throw new HttpError(400, "Give the event a name.");
  let slug: string;
  if (input.slug) {
    slug = input.slug.trim().toLowerCase();
    if (!SLUG_RE.test(slug)) throw new HttpError(400, "Use 3 to 40 lowercase letters, numbers and dashes for the address.");
    if (await db.query.events.findFirst({ where: eq(events.slug, slug), columns: { id: true } })) throw new HttpError(409, "That address is taken.");
  } else slug = await freeSlug(name);
  const [ev] = await db.insert(events).values({ name, slug, organizationId: input.organizationId, createdBy: input.by }).returning();
  await setSetting(ev.id, "event", { ...DEFAULTS.event, name });
  await currentLinkSlug(ev.id);
  return ev;
}

/**
 * Where an event's public page lives: the root of the domain for the home event (unless that domain
 * shows the product page), /e/<slug> for the others.
 */
export async function eventPageUrl(eventId: string): Promise<string> {
  const [ev, home, base] = await Promise.all([eventById(eventId), homeEvent(), publicBaseUrl(eventId)]);
  if (!ev) return base;
  if (home?.id === ev.id && !productHosts().has(new URL(base).host)) return base;
  return `${base}/e/${ev.slug}`;
}
