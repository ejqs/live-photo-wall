"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { user } from "@/db/schema";
import { eventsOf } from "@/lib/orgs";
import { getMe, setEventCookie } from "@/lib/session";

/** Open another event you're on the team of. It's remembered for the next time you sign in. */
export async function switchEvent(eventId: string): Promise<{ error?: string }> {
  const me = await getMe();
  if (!me) return { error: "Please sign in again." };
  const id = z.string().uuid().safeParse(eventId);
  if (!id.success) return { error: "That event is gone." };
  const target = (await eventsOf(me.id)).find((e) => e.id === id.data);
  if (!target) return { error: "You're not on that event's team." };
  if (target.disabled && !me.platformAdmin) return { error: "That event is switched off." };
  await setEventCookie(target.id);
  await db.update(user).set({ eventId: target.id }).where(eq(user.id, me.id));
  return {};
}
