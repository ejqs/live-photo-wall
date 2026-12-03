"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { events } from "@/db/schema";
import { HttpError, requireRole, type Scoped } from "@/lib/session";
import { designPreset } from "@/lib/design-presets";
import { bumpManifest, getSetting, updateSetting, type Design } from "@/lib/settings";
import { PRESETS as MOTION_PRESETS } from "@/wallmotion/builtins";
import { DEFAULT_SLIDERS } from "@/wallmotion/types";
import { DEFAULTS } from "@/lib/settings-types";

const NO_REVIEW_INTRO = "Share a favorite memory and watch it show up on the big screen.";

type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

async function run<T>(fn: (me: Scoped) => Promise<T>): Promise<Result<T>> {
  try {
    const me = await requireRole("owner");
    const data = await fn(me);
    revalidatePath("/account", "layout");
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

/** Pick a look: replace the wall design with a ready-made one (keeping the name and tagline) and set its motion pace. */
export async function setupLook(presetId: string) {
  return run(async (me) => {
    const preset = designPreset(z.string().max(40).parse(presetId));
    if (!preset) throw new HttpError(400, "Pick one of the looks.");
    const { name } = await getSetting(me.eventId, "event");
    await updateSetting(me.eventId, "design", (cur) => {
      const sub = cur.draft.layers.find((l) => l.id === "subtitle");
      const tagline = sub?.type === "text" && !sub.hidden ? sub.text : "";
      const design = preset.build(name, tagline);
      return { ...cur, draft: design, published: design, publishedVersion: cur.publishedVersion + 1, publishedAt: new Date().toISOString() };
    });
    const pace = MOTION_PRESETS.find((p) => p.name === preset.motion);
    await updateSetting(me.eventId, "motion", (cur) => ({
      ...cur,
      preset: preset.motion,
      // keep the grid size; it depends on the screen, not the look
      sliders: { ...DEFAULT_SLIDERS, ...pace?.s, cols: cur.sliders.cols, rows: cur.sliders.rows },
      version: cur.version + 1,
    }));
    await bumpManifest(me.eventId);
  });
}

/** Step 2: what guests see when they scan the QR code. */
export async function setupGuests(input: { headline: string; intro: string }) {
  return run(async (me) => {
    const v = z
      .object({
        headline: z.string().trim().min(1, "Add a headline.").max(80),
        intro: z.string().trim().max(400),
      })
      .parse(input);
    await updateSetting(me.eventId, "guest", (cur) => ({ ...cur, headline: v.headline, intro: v.intro }));
  });
}

const Rules = z.object({
  review: z.boolean(),
  captionRequired: z.boolean(),
  perGuest: z.number().int().min(1).max(100),
  camera: z.boolean(),
  library: z.boolean(),
  countdown: z.boolean(),
  gallery: z.boolean(),
  order: z.enum(["filename", "random", "guests-first"]),
  retentionDays: z.number().int().min(1).max(3650),
  publicPage: z.boolean(),
});
export type SetupRules = z.infer<typeof Rules>;

/** Step 3: the common settings (approval, limits, sharing, play order, retention), in one place. */
export async function setupRules(input: SetupRules) {
  return run(async (me) => {
    const v = Rules.parse(input);
    if (!v.camera && !v.library) throw new HttpError(400, "Leave at least one way for guests to add photos.");
    await updateSetting(me.eventId, "guest", (cur) => ({
      ...cur,
      autoApprove: !v.review,
      // the stock intro promises a review; keep it honest when photos go straight up
      intro: !v.review && cur.intro === DEFAULTS.guest.intro ? NO_REVIEW_INTRO : v.review && cur.intro === NO_REVIEW_INTRO ? DEFAULTS.guest.intro : cur.intro,
      captionRequired: v.captionRequired,
      perGuest: v.perGuest,
      camera: v.camera,
      library: v.library,
      countdown: v.countdown,
      gallery: v.gallery,
    }));
    await updateSetting(me.eventId, "playlist", (cur) => ({ ...cur, order: v.order }));
    await updateSetting(me.eventId, "event", (cur) => ({ ...cur, retentionDays: v.retentionDays }));
    await updateSetting(me.eventId, "landing", (cur) => ({ ...cur, published: v.publicPage }));
    await bumpManifest(me.eventId);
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
