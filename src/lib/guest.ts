import "server-only";
import crypto from "node:crypto";
import { and, eq, gt, isNull, or } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { events, guestLinks, guests } from "@/db/schema";
import { appUrl } from "./env";
import { getSetting } from "./settings";

/** One guest cookie per event, so the same phone can be a guest at two parties. */
function cookieName(eventId: string) {
  return `lpw_guest_${eventId.replace(/-/g, "").slice(0, 12)}`;
}

function secret() {
  return process.env.BETTER_AUTH_SECRET ?? "dev-secret";
}

function sign(eventId: string, id: string) {
  return crypto.createHmac("sha256", secret()).update(`guest:${eventId}:${id}`).digest("base64url").slice(0, 22);
}

function verify(raw: string | undefined, mac: (id: string) => string): string | null {
  if (!raw) return null;
  const [id, got] = raw.split(".");
  if (!id || !got || got.length !== 22) return null;
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(mac(id))) ? id : null;
}

/** Cookie from before events existed (one event per app). Still honored when the guest belongs to this event. */
const LEGACY_COOKIE = "lpw_guest";
const legacySign = (id: string) => crypto.createHmac("sha256", secret()).update(`guest:${id}`).digest("base64url").slice(0, 22);

/** The guest id from this event's signed cookie, if any. */
export async function guestIdFromCookie(eventId: string): Promise<string | null> {
  const jar = await cookies();
  const id = verify(jar.get(cookieName(eventId))?.value, (x) => sign(eventId, x));
  if (id) return id;
  const legacy = verify(jar.get(LEGACY_COOKIE)?.value, legacySign);
  if (!legacy) return null;
  const g = await db.query.guests.findFirst({ where: and(eq(guests.id, legacy), eq(guests.eventId, eventId)), columns: { id: true } });
  return g?.id ?? null;
}

export async function currentGuest(eventId: string) {
  const id = await guestIdFromCookie(eventId);
  if (!id) return null;
  return (await db.query.guests.findFirst({ where: and(eq(guests.id, id), eq(guests.eventId, eventId)) })) ?? null;
}

/** Find or create the guest for this browser, updating their name. */
export async function ensureGuest(eventId: string, name: string) {
  const clean = name.trim().slice(0, 60);
  const existing = await currentGuest(eventId);
  if (existing) {
    if (existing.name !== clean && clean) await db.update(guests).set({ name: clean }).where(eq(guests.id, existing.id));
    return { ...existing, name: clean || existing.name };
  }
  const [g] = await db.insert(guests).values({ eventId, name: clean }).returning();
  (await cookies()).set(cookieName(eventId), `${g.id}.${sign(eventId, g.id)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: appUrl().startsWith("https://"),
    path: "/",
    maxAge: 60 * 60 * 24 * 120,
  });
  return g;
}

/** The event behind a guest link, if the link is usable right now and the event is switched on. */
export async function eventForLink(slug: string): Promise<string | null> {
  if (!slug || slug.length > 40) return null;
  const [row] = await db
    .select({ eventId: guestLinks.eventId })
    .from(guestLinks)
    .innerJoin(events, eq(events.id, guestLinks.eventId))
    .where(and(eq(guestLinks.slug, slug), or(isNull(guestLinks.expiresAt), gt(guestLinks.expiresAt, new Date())), isNull(events.disabledAt)))
    .limit(1);
  return row?.eventId ?? null;
}

/** The event a guest link belongs to, even when the link has expired (for the "link expired" page). */
export async function eventOfAnyLink(slug: string): Promise<string | null> {
  if (!slug || slug.length > 40) return null;
  const row = await db.query.guestLinks.findFirst({ where: eq(guestLinks.slug, slug), columns: { eventId: true } });
  return row?.eventId ?? null;
}

/** The event's current (non-expiring) guest link, created on first use. */
export async function currentLinkSlug(eventId: string): Promise<string> {
  const row = await db.query.guestLinks.findFirst({ where: and(eq(guestLinks.eventId, eventId), isNull(guestLinks.expiresAt)) });
  if (row) return row.slug;
  const slug = newSlug();
  await db.insert(guestLinks).values({ slug, eventId }).onConflictDoNothing();
  return slug;
}

export function newSlug() {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(6);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export async function publicBaseUrl(eventId: string): Promise<string> {
  const ev = await getSetting(eventId, "event");
  return (ev.publicUrl || appUrl()).replace(/\/+$/, "");
}

export async function guestLinkUrl(eventId: string): Promise<string> {
  return `${await publicBaseUrl(eventId)}/u/${await currentLinkSlug(eventId)}`;
}
