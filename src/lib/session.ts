import "server-only";
import { asc, count, eq, inArray } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import { events, member, user } from "@/db/schema";
import { auth, type Role } from "./auth";

const RANK: Record<Role, number> = { moderator: 1, admin: 2, owner: 3 };

/**
 * The event someone has open. Anyone on several events switches with it; a platform admin can also
 * use it to open any event's admin (support).
 */
export const EVENT_COOKIE = "lpw_event";
/** @deprecated old name */
export const ACT_AS_COOKIE = EVENT_COOKIE;

export type Me = {
  id: string;
  name: string;
  email: string;
  /** Their role on the open event's organization. */
  role: Role;
  /** The event this request works on. Every query in the admin is scoped to it. */
  eventId: string | null;
  /** The organization that event belongs to. */
  organizationId: string | null;
  /** False when the event was turned off by a platform admin. */
  eventActive: boolean;
  platformAdmin: boolean;
  /** A platform admin looking at an event they aren't on the team of. */
  actingAs: boolean;
};

/** A signed-in person working on an event. */
export type Scoped = Me & { eventId: string; organizationId: string };

type EventRef = { id: string; organizationId: string; disabledAt: Date | null; createdAt: Date };

/** The signed-in person and the event they work on. Cached for the length of one request. */
export const getMe = cache(async (): Promise<Me | null> => {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s) return null;
  // read access from the database, not the cookie cache, so removing someone or disabling an event applies at once
  const row = await db.query.user.findFirst({ where: eq(user.id, s.user.id) });
  if (!row) return null;
  const platformAdmin = !!row.platformAdmin;
  const memberships = await db.select({ org: member.organizationId, role: member.role }).from(member).where(eq(member.userId, row.id));
  const roleIn = (org: string): Role | null => {
    const r = memberships.find((m) => m.org === org)?.role;
    return r ? ((r in RANK ? r : "moderator") as Role) : null;
  };
  const mine: EventRef[] = memberships.length
    ? await db
        .select({ id: events.id, organizationId: events.organizationId, disabledAt: events.disabledAt, createdAt: events.createdAt })
        .from(events)
        .where(inArray(events.organizationId, memberships.map((m) => m.org)))
        .orderBy(asc(events.createdAt))
    : [];

  let ev: EventRef | null = null;
  let actingAs = false;
  const chosen = (await cookies()).get(EVENT_COOKIE)?.value;
  if (chosen && UUID_RE.test(chosen)) {
    ev = mine.find((e) => e.id === chosen) ?? null;
    if (!ev && platformAdmin) {
      ev = (await db.query.events.findFirst({ where: eq(events.id, chosen), columns: { id: true, organizationId: true, disabledAt: true, createdAt: true } })) ?? null;
      actingAs = !!ev;
    }
  }
  // otherwise: the event they opened last, else their first event that's switched on
  ev ??= mine.find((e) => e.id === row.eventId) ?? mine.find((e) => !e.disabledAt) ?? mine[0] ?? null;

  const role: Role = ev ? (actingAs ? "owner" : (roleIn(ev.organizationId) ?? "moderator")) : "moderator";
  // a platform admin can always open an event, even a turned-off one
  const eventActive = !!ev && (!ev.disabledAt || platformAdmin);
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role,
    eventId: ev?.id ?? null,
    organizationId: ev?.organizationId ?? null,
    eventActive,
    platformAdmin,
    actingAs,
  };
});

const UUID_RE = /^[0-9a-f-]{36}$/;

/** Open an event (null: go back to the default one). Callers check access first. */
export async function setEventCookie(eventId: string | null) {
  const jar = await cookies();
  if (!eventId) return void jar.delete(EVENT_COOKIE);
  jar.set(EVENT_COOKIE, eventId, {
    httpOnly: true,
    sameSite: "lax",
    secure: (process.env.BETTER_AUTH_URL ?? "").startsWith("https://"),
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export function can(me: Pick<Me, "role"> | null, min: Role) {
  return !!me && RANK[me.role] >= RANK[min];
}

/** Where someone lands after signing in. */
export function homeFor(me: Me): string {
  if (me.eventId && me.eventActive) return "/account";
  if (me.platformAdmin) return "/admin";
  return "/sign-in";
}

/** For admin pages: redirect to sign-in (or to the overview when the role is too low). */
export async function requirePage(min: Role = "moderator"): Promise<Scoped> {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  if (!me.eventId || !me.eventActive) redirect(me.platformAdmin ? "/admin" : "/sign-in");
  if (!can(me, min)) redirect("/account");
  return me as Scoped;
}

/** For /admin pages. */
export async function requirePlatformPage(): Promise<Me> {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  if (!me.platformAdmin) redirect("/account");
  return me;
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** For server actions and route handlers that work on the signed-in person's event. */
export async function requireRole(min: Role = "moderator"): Promise<Scoped> {
  const me = await getMe();
  if (!me) throw new HttpError(401, "Please sign in again.");
  if (!me.eventId || !me.eventActive) throw new HttpError(403, "This event isn't available.");
  if (!can(me, min)) throw new HttpError(403, "You don't have access to that.");
  return me as Scoped;
}

export async function requirePlatformAdmin(): Promise<Me> {
  const me = await getMe();
  if (!me) throw new HttpError(401, "Please sign in again.");
  if (!me.platformAdmin) throw new HttpError(403, "You don't have access to that.");
  return me;
}

export async function hasAnyUser() {
  const [r] = await db.select({ n: count() }).from(user);
  return (r?.n ?? 0) > 0;
}

/**
 * Create an account directly (sign-up is disabled). With no password, the person
 * can't sign in until they open an invite link and choose one. Put them on a team with addMember.
 */
export async function createAccount(input: { name: string; email: string; password?: string | null; platformAdmin?: boolean }) {
  const ctx = await auth.$context;
  const email = input.email.trim().toLowerCase();
  if (await ctx.internalAdapter.findUserByEmail(email)) throw new HttpError(409, "Someone already uses that email.");
  if (input.password != null && input.password.length < 10) throw new HttpError(400, "Use a password of at least 10 characters.");
  const created = await ctx.internalAdapter.createUser(
    {
      email,
      name: input.name.trim() || email,
      emailVerified: true,
      platformAdmin: !!input.platformAdmin,
    },
    { method: "admin" },
  );
  if (input.password != null) await setPassword(created.id, input.password);
  return created;
}

/** Set (or replace) someone's password and sign them out everywhere. */
export async function setPassword(userId: string, password: string) {
  if (password.length < 10) throw new HttpError(400, "Use a password of at least 10 characters.");
  const ctx = await auth.$context;
  const hash = await ctx.password.hash(password);
  const existing = (await ctx.internalAdapter.findAccounts(userId)).find((a) => a.providerId === "credential");
  if (existing) await ctx.internalAdapter.updatePassword(userId, hash);
  else await ctx.internalAdapter.linkAccount({ userId, providerId: "credential", accountId: userId, password: hash });
  await ctx.internalAdapter.deleteUserSessions(userId);
}

export function jsonError(e: unknown): Response {
  if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
  console.error(e);
  return Response.json({ error: "Something went wrong. Try again." }, { status: 500 });
}
