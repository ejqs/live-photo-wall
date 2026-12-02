"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { events } from "@/db/schema";
import { HttpError, requireRole, type Scoped } from "@/lib/session";
import { bumpManifest, updateSetting, type Design } from "@/lib/settings";

type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

async function run<T>(fn: (me: Scoped) => Promise<T>): Promise<Result<T>> {
  try {
    const me = await requireRole("owner");
    const data = await fn(me);
    revalidatePath("/admin", "layout");
    return { ok: true, data };
  } catch (e) {
    if (e instanceof HttpError) return { ok: false, error: e.message };
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Check the form." };
    console.error(e);
    return { ok: false, error: "Something went wrong. Try again." };
  }
}

/** Put the event's name and tagline on the wall's title layers (draft and published). */
function retitle(d: Design, title: string, tagline: string): Design {
  return {
    ...d,
    layers: d.layers.map((l) => {
      if (l.type !== "text") return l;
      if (l.id === "title") return { ...l, text: title };
      if (l.id === "subtitle") return { ...l, text: tagline, hidden: !tagline || l.hidden };
      return l;
    }),
  };
}

/** Step 1: the event's name, tagline and end time. */
export async function setupEvent(input: { name: string; tagline: string; endsAt: string | null }) {
  return run(async (me) => {
    const v = z
      .object({
        name: z.string().trim().min(1, "Give your event a name.").max(80),
        tagline: z.string().trim().max(120),
        endsAt: z.string().datetime({ offset: true }).nullable(),
      })
      .parse(input);
    await updateSetting(me.eventId, "event", (cur) => ({ ...cur, name: v.name, endsAt: v.endsAt }));
    await db.update(events).set({ name: v.name }).where(eq(events.id, me.eventId));
    await updateSetting(me.eventId, "design", (cur) => ({
      ...cur,
      draft: retitle(cur.draft, v.name, v.tagline),
      published: retitle(cur.published, v.name, v.tagline),
      publishedVersion: cur.publishedVersion + 1,
      publishedAt: new Date().toISOString(),
    }));
    await bumpManifest(me.eventId);
  });
}

/** Step 2: what guests see, and whether photos need a review first. */
export async function setupGuests(input: { headline: string; intro: string; review: boolean; captionRequired: boolean }) {
  return run(async (me) => {
    const v = z
      .object({
        headline: z.string().trim().min(1, "Add a headline.").max(80),
        intro: z.string().trim().max(400),
        review: z.boolean(),
        captionRequired: z.boolean(),
      })
      .parse(input);
    await updateSetting(me.eventId, "guest", (cur) => ({
      ...cur,
      headline: v.headline,
      intro: v.intro,
      autoApprove: !v.review,
      captionRequired: v.captionRequired,
    }));
  });
}

/** Last step (or "skip for now"). */
export async function finishSetup(skipped: boolean) {
  return run(async (me) => {
    await updateSetting(me.eventId, "onboarding", (cur) => ({ ...cur, completedAt: new Date().toISOString(), skipped: !!skipped }));
  });
}

/** Hide the "Getting started" checklist on the overview. */
export async function hideChecklist() {
  return run(async (me) => {
    await updateSetting(me.eventId, "onboarding", (cur) => ({ ...cur, checklistHidden: true }));
  });
}
