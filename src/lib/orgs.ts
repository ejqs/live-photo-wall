import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { account, events, member, organization } from "@/db/schema";
import { auth, type Role } from "./auth";
import { slugify } from "./events";
import { HttpError } from "./session";

export const ROLES = ["owner", "admin", "moderator"] as const satisfies readonly Role[];
export const asRole = (r: string | null | undefined): Role => ((ROLES as readonly string[]).includes(r ?? "") ? (r as Role) : "moderator");

export type Membership = { organizationId: string; organizationName: string; role: Role };

/** Every organization someone is on, oldest first. */
export async function membershipsOf(userId: string): Promise<Membership[]> {
  const rows = await db
    .select({ organizationId: member.organizationId, organizationName: organization.name, role: member.role })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(eq(member.userId, userId))
    .orderBy(asc(member.createdAt));
  return rows.map((r) => ({ ...r, role: asRole(r.role) }));
}

export type MyEvent = { id: string; name: string; slug: string; disabled: boolean; organizationId: string; organizationName: string; role: Role };

/** The events someone can open through their organizations (for the event switcher). */
export async function eventsOf(userId: string): Promise<MyEvent[]> {
  const mine = await membershipsOf(userId);
  if (!mine.length) return [];
  const rows = await db
    .select({ id: events.id, name: events.name, slug: events.slug, disabledAt: events.disabledAt, organizationId: events.organizationId })
    .from(events)
    .where(inArray(events.organizationId, mine.map((m) => m.organizationId)))
    .orderBy(asc(events.createdAt));
  return rows.map((e) => {
    const m = mine.find((x) => x.organizationId === e.organizationId)!;
    return { id: e.id, name: e.name, slug: e.slug, disabled: !!e.disabledAt, organizationId: e.organizationId, organizationName: m.organizationName, role: m.role };
  });
}

export async function memberRow(organizationId: string, userId: string) {
  return (await db.query.member.findFirst({ where: and(eq(member.organizationId, organizationId), eq(member.userId, userId)) })) ?? null;
}

async function freeOrgSlug(wanted: string) {
  const base = slugify(wanted).slice(0, 36).replace(/-+$/g, "") || "org";
  for (let i = 1; i < 500; i++) {
    const s = i === 1 ? base : `${base}-${i}`;
    if (!(await db.query.organization.findFirst({ where: eq(organization.slug, s), columns: { id: true } }))) return s;
  }
  throw new HttpError(409, "Pick another name.");
}

/** A new organization, with `ownerId` as its first owner. */
export async function createOrganization(input: { name: string; ownerId: string }) {
  const name = input.name.trim().slice(0, 80);
  if (!name) throw new HttpError(400, "Give the organization a name.");
  const org = await auth.api.createOrganization({ body: { name, slug: await freeOrgSlug(name), userId: input.ownerId } });
  if (!org) throw new HttpError(500, "Could not create the organization.");
  return org;
}

/** Put someone on an organization's team. Fails if they're on it already. */
export async function addMember(organizationId: string, userId: string, role: Role) {
  if (await memberRow(organizationId, userId)) throw new HttpError(409, "They're already on this team.");
  await auth.api.addMember({ body: { organizationId, userId, role } });
}

/** Whether someone already chose a password (if not, they still need an invite link). */
export async function hasPassword(userId: string) {
  const row = await db.query.account.findFirst({ where: and(eq(account.userId, userId), eq(account.providerId, "credential")), columns: { password: true } });
  return !!row?.password;
}

/**
 * Whether an owner of `organizationId` may reset this person's password or send them a new invite
 * link: only when they're on no other team and aren't a platform admin, so one organization can't
 * take over an account another organization also uses.
 */
export async function onlyOnThisTeam(organizationId: string, userId: string, platformAdmin: boolean) {
  if (platformAdmin) return false;
  const all = await db.select({ org: member.organizationId }).from(member).where(eq(member.userId, userId));
  return all.every((m) => m.org === organizationId);
}
