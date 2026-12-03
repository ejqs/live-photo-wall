"use server";

import { and, eq, isNotNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { assets, events, exportsTable, member, organization, photos, user } from "@/db/schema";
import { createEvent, SLUG_RE } from "@/lib/events";
import { createInvite, type InviteLink } from "@/lib/invites";
import { addMember, createOrganization, hasPassword, memberRow } from "@/lib/orgs";
import { keys, storage } from "@/lib/storage";
import { createAccount, EVENT_COOKIE, HttpError, requirePlatformAdmin, setEventCookie, type Me } from "@/lib/session";

type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

async function run<T>(fn: (me: Me) => Promise<T>): Promise<Result<T>> {
  try {
    const me = await requirePlatformAdmin();
    const data = await fn(me);
    revalidatePath("/admin");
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

/** What happened to a host: a new account gets an invite link; someone who already has a password just sees the event next time they sign in. */
export type HostAdded = { invite: InviteLink | null; existing: boolean };

/** The account for this email, or a new one without a password. */
async function accountFor(host: { name: string; email: string }) {
  const email = host.email.trim().toLowerCase();
  const found = await db.query.user.findFirst({ where: eq(user.email, email) });
  if (found) return { u: found, created: false };
  return { u: await createAccount({ name: host.name, email }), created: true };
}

async function inviteIfNeeded(a: { u: { id: string }; created: boolean }, organizationId: string, by: string): Promise<HostAdded> {
  if (!a.created && (await hasPassword(a.u.id))) return { invite: null, existing: true };
  return { invite: await createInvite(a.u.id, by, organizationId), existing: false };
}

async function orgOrThrow(id: string) {
  const org = await db.query.organization.findFirst({ where: eq(organization.id, z.string().min(1).max(60).parse(id)) });
  if (!org) throw new HttpError(404, "That organization is gone.");
  return org;
}

/**
 * Provision an event. Either in a new organization, whose first owner is the host (a new account
 * with an invite link, or an existing account that simply gets the new organization), or in an
 * organization that already exists, whose team gets the event at once.
 */
export async function provisionEvent(input: {
  name: string;
  slug: string;
  organizationId?: string | null;
  organizationName?: string;
  hostName?: string;
  hostEmail?: string;
}) {
  return run(async (me): Promise<{ eventId: string; slug: string; host: HostAdded | null }> => {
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
    if (input.organizationId) {
      const org = await orgOrThrow(input.organizationId);
      const ev = await createEvent({ name: v.name, slug: v.slug || null, organizationId: org.id, by: me.email });
      return { eventId: ev.id, slug: ev.slug, host: null };
    }
    const host = Host.parse({ name: input.hostName, email: input.hostEmail });
    const orgName = z.string().trim().max(80).parse(input.organizationName ?? "") || v.name;
    if (v.slug && (await db.query.events.findFirst({ where: eq(events.slug, v.slug), columns: { id: true } }))) throw new HttpError(409, "That address is taken.");
    const acct = await accountFor(host);
    const org = await createOrganization({ name: orgName, ownerId: acct.u.id });
    try {
      const ev = await createEvent({ name: v.name, slug: v.slug || null, organizationId: org.id, by: me.email });
      return { eventId: ev.id, slug: ev.slug, host: await inviteIfNeeded(acct, org.id, me.email) };
    } catch (e) {
      // don't leave an empty organization (or an account nobody can use) behind
      await db.delete(member).where(eq(member.organizationId, org.id));
      await db.delete(organization).where(eq(organization.id, org.id));
      if (acct.created) await db.delete(user).where(eq(user.id, acct.u.id));
      throw e;
    }
  });
}

/** Add another owner to an organization (for example a co-host). Someone with an account already just gets it added. */
export async function addHost(organizationId: string, input: { name: string; email: string }) {
  return run(async (me) => {
    const org = await orgOrThrow(organizationId);
    const host = Host.parse(input);
    const acct = await accountFor(host);
    await addMember(org.id, acct.u.id, "owner");
    return inviteIfNeeded(acct, org.id, me.email);
  });
}

/** A fresh invite link for someone on a team: also how a host who forgot their password gets back in. */
export async function hostInviteLink(userId: string, organizationId: string) {
  return run(async (me) => {
    const org = await orgOrThrow(organizationId);
    const m = await db.query.member.findFirst({ where: and(eq(member.userId, z.string().max(60).parse(userId)), eq(member.organizationId, org.id)) });
    if (!m) throw new HttpError(404, "That person isn't on this team.");
    return createInvite(m.userId, me.email, org.id);
  });
}

export async function renameOrganization(organizationId: string, name: string) {
  return run(async () => {
    const org = await orgOrThrow(organizationId);
    await db
      .update(organization)
      .set({ name: z.string().trim().min(1, "Give the organization a name.").max(80).parse(name) })
      .where(eq(organization.id, org.id));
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
 * Delete an event and everything in it (photos, walls, settings, exports). Its organization and team
 * stay. The caller must type the event's address to confirm. Files are removed from the bucket
 * afterwards, except photo files another event also uses.
 */
export async function deleteEvent(eventId: string, confirmSlug: string) {
  return run(async (me) => {
    const ev = await eventOrThrow(eventId);
    if (confirmSlug.trim().toLowerCase() !== ev.slug) throw new HttpError(400, "Type the event's address to confirm.");
    if (await memberRow(ev.organizationId, me.id)) throw new HttpError(400, "You can't delete an event you're on the team of.");
    const [hashes, assetRows, exportRows] = await Promise.all([
      db.selectDistinct({ hash: photos.hash }).from(photos).where(eq(photos.eventId, ev.id)),
      db.select({ key: assets.key }).from(assets).where(eq(assets.eventId, ev.id)),
      db.select({ key: exportsTable.key }).from(exportsTable).where(and(eq(exportsTable.eventId, ev.id), isNotNull(exportsTable.key))),
    ]);
    await db.update(user).set({ eventId: null }).where(eq(user.eventId, ev.id));
    await db.delete(events).where(eq(events.id, ev.id));
    const jar = await cookies();
    if (jar.get(EVENT_COOKIE)?.value === ev.id) jar.delete(EVENT_COOKIE);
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

/** Open any event's admin (as its owner when you aren't on its team). Null goes back to your own events. */
export async function openEvent(eventId: string | null) {
  return run(async () => {
    if (!eventId) return void (await setEventCookie(null));
    const ev = await eventOrThrow(eventId);
    await setEventCookie(ev.id);
  });
}
