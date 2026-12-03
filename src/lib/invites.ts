import "server-only";
import crypto from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { invites, user } from "@/db/schema";
import { appUrl } from "./env";
import { HttpError, setPassword } from "./session";

export const INVITE_DAYS = 7;

const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

export type InviteLink = { url: string; expiresAt: number };

/**
 * A one-time link the person opens to choose their password. Earlier unused links for the same
 * person stop working. Only the hash of the token is stored, so the link is shown once.
 */
export async function createInvite(userId: string, by: string, organizationId: string | null = null): Promise<InviteLink> {
  const token = crypto.randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + INVITE_DAYS * 86400_000);
  await db.update(invites).set({ usedAt: new Date() }).where(and(eq(invites.userId, userId), isNull(invites.usedAt)));
  await db.insert(invites).values({ tokenHash: hashToken(token), userId, organizationId, expiresAt, createdBy: by });
  return { url: `${appUrl().replace(/\/+$/, "")}/invite/${token}`, expiresAt: expiresAt.getTime() };
}

/** The person an invite is for, if the link is still good. */
export async function inviteFor(token: string) {
  if (!token || token.length > 100) return null;
  const [row] = await db
    .select({ invite: invites, user })
    .from(invites)
    .innerJoin(user, eq(user.id, invites.userId))
    .where(and(eq(invites.tokenHash, hashToken(token)), isNull(invites.usedAt), gt(invites.expiresAt, new Date())))
    .limit(1);
  return row ?? null;
}

/** Use an invite: set the password and mark the link used. Returns the email so the caller can sign in. */
export async function acceptInvite(token: string, password: string): Promise<string> {
  const row = await inviteFor(token);
  if (!row) throw new HttpError(410, "This invite link has expired or was already used. Ask for a new one.");
  // mark used first so the same link can't be raced twice
  const used = await db
    .update(invites)
    .set({ usedAt: new Date() })
    .where(and(eq(invites.id, row.invite.id), isNull(invites.usedAt)))
    .returning({ id: invites.id });
  if (!used.length) throw new HttpError(410, "This invite link was already used.");
  await setPassword(row.user.id, password);
  return row.user.email;
}
