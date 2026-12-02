"use server";

import { and, eq, isNotNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { assets, events, exportsTable, photos, user } from "@/db/schema";
import { appUrl } from "@/lib/env";
import { createEvent, SLUG_RE } from "@/lib/events";
import { createInvite, type InviteLink } from "@/lib/invites";
import { keys, storage } from "@/lib/storage";
import { ACT_AS_COOKIE, createAccount, HttpError, requirePlatformAdmin, type Me } from "@/lib/session";

type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

async function run<T>(fn: (me: Me) => Promise<T>): Promise<Result<T>> {
  try {
    const me = await requirePlatformAdmin();
    const data = await fn(me);
    revalidatePath("/platform");
    return { ok: true, data };
  } catch (e) {
    if (e instanceof HttpError) return { ok: false, error: e.message };
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Check the form." };
    console.error(e);
    return { ok: false, error: "Something went wrong. Try again." };
  }
}

const Host = z.object({
  name: z.string().trim().min(1, "Add the host's name.").max(60),
  email: z.email("Add the host's email.").max(200),
});

async function eventOrThrow(id: string) {
  const ev = await db.query.events.findFirst({ where: eq(events.id, z.string().uuid().parse(id)) });
  if (!ev) throw new HttpError(404, "That event is gone.");
  return ev;
}

/**
 * Provision an event: a new, empty event plus an owner account for its host. The host gets an
 * invite link (shown once) to choose their password; on first sign-in they go through onboarding.
 */
export async function provisionEvent(input: { name: string; slug: string; hostName: string; hostEmail: string }) {
  return run(async (me): Promise<{ eventId: string; slug: string; invite: InviteLink }> => {
    const v = z
      .object({
        name: z.string().trim().min(1, "Give the event a name.").max(80),
        slug: z
          .string()
          .trim()
          .toLowerCase()
          .max(40)
          .refine((s) => !s || SLUG_RE.test(s), "Use 3 to 40 lowercase letters, numbers and dashes for the address."),
      })
      .parse(input);
    const host = Host.parse({ name: input.hostName, email: input.hostEmail });
    const existing = await db.query.user.findFirst({ where: eq(user.email, host.email.trim().toLowerCase()), columns: { id: true } });
    if (existing) throw new HttpError(409, "Someone already uses that email. Each person can be on one event.");
    const ev = await createEvent({ name: v.name, slug: v.slug || null, by: me.email });
    try {
      const u = await createAccount({ name: host.name, email: host.email, role: "owner", eventId: ev.id });
      return { eventId: ev.id, slug: ev.slug, invite: await createInvite(u.id, me.email) };
    } catch (e) {
      // don't leave an event without a host behind
      await db.delete(events).where(eq(events.id, ev.id));
      throw e;
    }
  });
}

/** Add another owner to an event (for example a co-host). */
export async function addHost(eventId: string, input: { name: string; email: string }) {
  return run(async (me) => {
    const ev = await eventOrThrow(eventId);
    const host = Host.parse(input);
    const u = await createAccount({ ...host, role: "owner", eventId: ev.id });
    return createInvite(u.id, me.email);
  });
}

/** A fresh invite link for someone on an event: also how a host who forgot their password gets back in. */
export async function hostInviteLink(userId: string) {
  return run(async (me) => {
    const u = await db.query.user.findFirst({ where: eq(user.id, z.string().max(60).parse(userId)) });
    if (!u?.eventId) throw new HttpError(404, "That person isn't on an event.");
    return createInvite(u.id, me.email);
  });
}

/** Switch an event off (hosts can't sign in, walls and guest links stop) or back on. Nothing is deleted. */
export async function setEventEnabled(eventId: string, enabled: boolean) {
  return run(async () => {
    const ev = await eventOrThrow(eventId);
    await db
      .update(events)
      .set({ disabledAt: enabled ? null : new Date() })
      .where(eq(events.id, ev.id));
  });
}

export async function renameEvent(eventId: string, input: { name: string; slug: string }) {
  return run(async () => {
    const ev = await eventOrThrow(eventId);
    const v = z
      .object({
        name: z.string().trim().min(1).max(80),
        slug: z.string().trim().toLowerCase().regex(SLUG_RE, "Use 3 to 40 lowercase letters, numbers and dashes for the address."),
      })
      .parse(input);
    if (v.slug !== ev.slug && (await db.query.events.findFirst({ where: eq(events.slug, v.slug), columns: { id: true } })))
      throw new HttpError(409, "That address is taken.");
    await db.update(events).set(v).where(eq(events.id, ev.id));
    const { updateSetting } = await import("@/lib/settings");
    await updateSetting(ev.id, "event", (cur) => ({ ...cur, name: v.name }));
  });
}

/**
 * Delete an event and everything in it (photos, walls, settings, exports, its team's accounts).
 * The caller must type the event's address to confirm. Files are removed from the bucket
 * afterwards, except photo files another event also uses.
 */
export async function deleteEvent(eventId: string, confirmSlug: string) {
  return run(async (me) => {
    const ev = await eventOrThrow(eventId);
    if (confirmSlug.trim().toLowerCase() !== ev.slug) throw new HttpError(400, "Type the event's address to confirm.");
    const mine = await db.query.user.findFirst({ where: eq(user.id, me.id), columns: { eventId: true } });
    if (mine?.eventId === ev.id) throw new HttpError(400, "You can't delete your own event.");
    const [hashes, assetRows, exportRows] = await Promise.all([
      db.selectDistinct({ hash: photos.hash }).from(photos).where(eq(photos.eventId, ev.id)),
      db.select({ key: assets.key }).from(assets).where(eq(assets.eventId, ev.id)),
      db.select({ key: exportsTable.key }).from(exportsTable).where(and(eq(exportsTable.eventId, ev.id), isNotNull(exportsTable.key))),
    ]);
    // platform admins keep their accounts; everyone else on the team is removed
    await db.update(user).set({ eventId: null }).where(and(eq(user.eventId, ev.id), eq(user.platformAdmin, true)));
    await db.delete(user).where(eq(user.eventId, ev.id));
    await db.delete(events).where(eq(events.id, ev.id));
    const jar = await cookies();
    if (jar.get(ACT_AS_COOKIE)?.value === ev.id) jar.delete(ACT_AS_COOKIE);
    void removeFiles(hashes.map((h) => h.hash), [...assetRows, ...exportRows].map((r) => r.key!).filter(Boolean));
  });
}

async function removeFiles(hashes: string[], otherKeys: string[]) {
  const s = storage();
  try {
    for (const key of otherKeys) await s.delete(key).catch(() => {});
    for (const hash of hashes) {
      const used = await db.query.photos.findFirst({ where: eq(photos.hash, hash), columns: { id: true } });
      if (!used) await Promise.allSettled([s.delete(keys.orig(hash)), s.delete(keys.view(hash)), s.delete(keys.thumb(hash))]);
    }
  } catch (e) {
    console.error("delete event files", e);
  }
}

/** Open an event's admin as its owner (support). Clear it to go back to your own event. */
export async function openEvent(eventId: string | null) {
  return run(async (me) => {
    const jar = await cookies();
    if (!eventId || eventId === me.eventId) {
      jar.delete(ACT_AS_COOKIE);
      return;
    }
    const ev = await eventOrThrow(eventId);
    jar.set(ACT_AS_COOKIE, ev.id, {
      httpOnly: true,
      sameSite: "lax",
      secure: appUrl().startsWith("https://"),
      path: "/",
      maxAge: 60 * 60 * 12,
    });
  });
}
