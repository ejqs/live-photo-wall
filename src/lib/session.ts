import "server-only";
import { count, eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import { events, user } from "@/db/schema";
import { auth, type Role } from "./auth";

const RANK: Record<Role, number> = { moderator: 1, admin: 2, owner: 3 };

/** A platform admin can open any event's admin; the chosen event lives in this cookie. */
export const ACT_AS_COOKIE = "lpw_event";

export type Me = {
  id: string;
  name: string;
  email: string;
  role: Role;
  /** The event this request works on. Every query in the admin is scoped to it. */
  eventId: string | null;
  /** False when the event was turned off by a platform admin. */
  eventActive: boolean;
  platformAdmin: boolean;
  /** A platform admin looking at someone else's event. */
  actingAs: boolean;
};

/** A signed-in person working on an event. */
export type Scoped = Me & { eventId: string };

/** The signed-in person and the event they work on. Cached for the length of one request. */
export const getMe = cache(async (): Promise<Me | null> => {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s) return null;
  // read the scope from the database, not the cookie cache, so moving or disabling an account applies at once
  const row = await db.query.user.findFirst({ where: eq(user.id, s.user.id) });
  if (!row) return null;
  const platformAdmin = !!row.platformAdmin;
  const own = { eventId: row.eventId ?? null, role: (row.role ?? "moderator") as Role, actingAs: false };
  let scope = own;
  if (platformAdmin) {
    const chosen = (await cookies()).get(ACT_AS_COOKIE)?.value;
    if (chosen && chosen !== own.eventId && /^[0-9a-f-]{36}$/.test(chosen) && (await eventState(chosen)) !== "missing") {
      scope = { eventId: chosen, role: "owner", actingAs: true };
    }
  }
  const state = scope.eventId ? await eventState(scope.eventId) : "missing";
  // a platform admin can always open an event, even a turned-off one
  const eventActive = state === "active" || (platformAdmin && state === "disabled");
  const { eventId, role, actingAs } = scope;
  return { id: row.id, name: row.name, email: row.email, role, eventId, eventActive, platformAdmin, actingAs };
});

async function eventState(id: string): Promise<"active" | "disabled" | "missing"> {
  const ev = await db.query.events.findFirst({ where: eq(events.id, id), columns: { disabledAt: true } });
  return !ev ? "missing" : ev.disabledAt ? "disabled" : "active";
}

export function can(me: Pick<Me, "role"> | null, min: Role) {
  return !!me && RANK[me.role] >= RANK[min];
}

/** Where someone lands after signing in. */
export function homeFor(me: Me): string {
  if (me.eventId && me.eventActive) return "/admin";
  if (me.platformAdmin) return "/platform";
  return "/sign-in";
}

/** For admin pages: redirect to sign-in (or to the overview when the role is too low). */
export async function requirePage(min: Role = "moderator"): Promise<Scoped> {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  if (!me.eventId || !me.eventActive) redirect(me.platformAdmin ? "/platform" : "/sign-in");
  if (!can(me, min)) redirect("/admin");
  return me as Scoped;
}

/** For /platform pages. */
export async function requirePlatformPage(): Promise<Me> {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  if (!me.platformAdmin) redirect("/admin");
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
 * can't sign in until they open an invite link and choose one.
 */
export async function createAccount(input: {
  name: string;
  email: string;
  password?: string | null;
  role: Role;
  eventId: string | null;
  platformAdmin?: boolean;
}) {
  const ctx = await auth.$context;
  const email = input.email.trim().toLowerCase();
  if (await ctx.internalAdapter.findUserByEmail(email)) throw new HttpError(409, "Someone already uses that email.");
  if (input.password != null && input.password.length < 10) throw new HttpError(400, "Use a password of at least 10 characters.");
  const created = await ctx.internalAdapter.createUser(
    {
      email,
      name: input.name.trim() || email,
      emailVerified: true,
      role: input.role,
      eventId: input.eventId,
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
