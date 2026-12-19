"use server";

import crypto from "node:crypto";
import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { assets, events, exportsTable, guestLinks, member, photos, user, walls } from "@/db/schema";
import type { Role } from "@/lib/auth";
import { publish } from "@/lib/bus";
import { newSlug } from "@/lib/guest";
import { createInvite, type InviteLink } from "@/lib/invites";
import { decide, deletePhoto, putBack, removeFromWall, reopen, setCaption } from "@/lib/photos";
import { addMember, hasPassword, memberRow, onlyOnThisTeam } from "@/lib/orgs";
import { createAccount, HttpError, requireRole, setPassword, type Scoped } from "@/lib/session";
import {
  DEFAULT_FALL,
  bumpManifest,
  getSetting,
  setSetting,
  updateSetting,
  type Design,
  type EventSettings,
  type GuestPageSettings,
  type LandingSettings,
  type MotionSettings,
  type PlaylistSettings,
  type PubmatSettings,
} from "@/lib/settings";
import { storage } from "@/lib/storage";
import { checkEffect } from "@/wallmotion";
import { setRecapLive } from "@/lib/recap";
import { setPubmatLive } from "@/lib/pubmat";
import { RecapSchema, RecapSize } from "@/recap/schema";
import type { RecapSettings } from "@/recap/types";

type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

async function run<T>(min: Role, fn: (me: Scoped) => Promise<T>, paths: string[] = []): Promise<Result<T>> {
  try {
    const me = await requireRole(min);
    const data = await fn(me);
    for (const p of paths) revalidatePath(p);
    return { ok: true, data };
  } catch (e) {
    if (e instanceof HttpError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Something went wrong. Try again." };
  }
}

const Ids = z.array(z.string().uuid()).min(1).max(500);

// ---------------- photos ----------------

export async function approvePhotos(ids: string[]) {
  return run("moderator", async (me) => (await decide(me.eventId, Ids.parse(ids), "approved", me.email)).length, ["/account", "/account/photos"]);
}

export async function rejectPhotos(ids: string[]) {
  return run("moderator", async (me) => (await decide(me.eventId, Ids.parse(ids), "rejected", me.email)).length, ["/account", "/account/photos"]);
}

export async function approveAllPending() {
  return run(
    "moderator",
    async (me) => {
      const rows = await db
        .select({ id: photos.id })
        .from(photos)
        .where(and(eq(photos.eventId, me.eventId), eq(photos.status, "pending")))
        .limit(500);
      return (await decide(me.eventId, rows.map((r) => r.id), "approved", me.email)).length;
    },
    ["/account", "/account/photos"],
  );
}

export async function undoDecision(id: string) {
  return run("moderator", async (me) => void (await reopen(me.eventId, z.string().uuid().parse(id))), ["/account/photos"]);
}

export async function takeOffWall(id: string) {
  return run("moderator", async (me) => void (await removeFromWall(me.eventId, z.string().uuid().parse(id), me.email)), ["/account/photos"]);
}

export async function putBackOnWall(id: string) {
  return run("moderator", async (me) => void (await putBack(me.eventId, z.string().uuid().parse(id))), ["/account/photos"]);
}

export async function editCaption(id: string, caption: string) {
  return run("moderator", async (me) => void (await setCaption(me.eventId, z.string().uuid().parse(id), z.string().max(140).parse(caption))), ["/account/photos"]);
}

export async function deleteRosterPhotos(ids: string[]) {
  return run(
    "admin",
    async (me) => {
      const list = await db
        .select()
        .from(photos)
        .where(and(eq(photos.eventId, me.eventId), inArray(photos.id, Ids.parse(ids)), eq(photos.source, "roster")));
      for (const p of list) await deletePhoto(me.eventId, p.id);
      return list.length;
    },
    ["/account/photos"],
  );
}

export async function setPlaylist(input: PlaylistSettings) {
  return run(
    "admin",
    async (me) => {
      const v = z
        .object({ order: z.enum(["filename", "random", "guests-first"]), fastLaneHold: z.number().min(0).max(120), fastLaneLead: z.number().min(1).max(15) })
        .parse(input);
      await setSetting(me.eventId, "playlist", v);
      await bumpManifest(me.eventId);
    },
    ["/account/photos"],
  );
}

// ---------------- guest link + guest page ----------------

export async function rotateGuestLink(graceMinutes = 30) {
  return run(
    "admin",
    async (me) => {
      const grace = new Date(Date.now() + Math.max(0, Math.min(24 * 60, graceMinutes)) * 60_000);
      await db
        .update(guestLinks)
        .set({ expiresAt: grace })
        .where(and(eq(guestLinks.eventId, me.eventId), isNull(guestLinks.expiresAt)));
      const slug = newSlug();
      await db.insert(guestLinks).values({ slug, eventId: me.eventId });
      await bumpManifest(me.eventId);
      return slug;
    },
    ["/account", "/account/guest"],
  );
}

const Hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export async function saveGuestSettings(input: GuestPageSettings) {
  return run(
    "admin",
    async (me) => {
      const v = z
        .object({
          open: z.boolean(),
          library: z.boolean(),
          camera: z.boolean(),
          captionRequired: z.boolean(),
          gallery: z.boolean(),
          countdown: z.boolean(),
          autoApprove: z.boolean(),
          perGuest: z.number().int().min(1).max(100),
          headline: z.string().trim().min(1).max(80),
          intro: z.string().trim().max(400),
          buttonColor: Hex,
          showLogos: z.boolean(),
          logoPosition: z.enum(["bottom", "top"]),
          logoAssetIds: z.array(z.string().uuid()).max(3),
          header: z.enum(["strip", "image"]),
          headerAssetId: z.string().uuid().nullable(),
        })
        .parse(input);
      if (!v.library && !v.camera) throw new HttpError(400, "Turn on at least one way to add photos.");
      await setSetting(me.eventId, "guest", v);
    },
    ["/account/guest"],
  );
}

export async function setUploadsOpen(open: boolean) {
  return run("admin", async (me) => void (await updateSetting(me.eventId, "guest", (g) => ({ ...g, open: !!open }))), ["/account", "/account/guest"]);
}

// ---------------- event + landing ----------------

export async function saveEventSettings(input: EventSettings) {
  return run(
    "admin",
    async (me) => {
      const v = z
        .object({
          name: z.string().trim().min(1).max(80),
          endsAt: z.string().datetime({ offset: true }).nullable(),
          retentionDays: z.number().int().min(1).max(3650),
          publicUrl: z.string().trim().url().max(200).nullable().or(z.literal("").transform(() => null)),
        })
        .parse(input);
      await setSetting(me.eventId, "event", { ...v, publicUrl: v.publicUrl ? v.publicUrl.replace(/\/+$/, "") : null });
      await db.update(events).set({ name: v.name }).where(eq(events.id, me.eventId));
      await bumpManifest(me.eventId);
    },
    ["/account", "/account/settings"],
  );
}

export async function saveLanding(input: LandingSettings) {
  return run(
    "admin",
    async (me) => {
      const v = z
        .object({
          published: z.boolean(),
          introDuring: z.string().trim().max(400),
          introAfter: z.string().trim().max(400),
          liveStrip: z.boolean(),
          galleryLink: z.boolean(),
          showVideo: z.boolean(),
        })
        .parse(input);
      await setSetting(me.eventId, "landing", v);
    },
    ["/account/landing", "/", "/e/[slug]"],
  );
}

// ---------------- design ----------------

const Layer = z.discriminatedUnion("type", [
  z.object({
    id: z.string().max(40),
    name: z.string().max(60),
    hidden: z.boolean().optional(),
    protect: z.boolean().optional(),
    type: z.literal("text"),
    text: z.string().max(300),
    font: z.string().max(60),
    size: z.number().min(0.5).max(60),
    letterSpacing: z.number().min(-0.2).max(1),
    weight: z.number().int().min(100).max(900),
    color: Hex,
    shadow: z.boolean(),
    uppercase: z.boolean(),
    align: z.enum(["left", "center", "right"]),
    x: z.number().min(-20).max(120),
    y: z.number().min(-20).max(120),
  }),
  z.object({
    id: z.string().max(40),
    name: z.string().max(60),
    hidden: z.boolean().optional(),
    protect: z.boolean().optional(),
    type: z.literal("image"),
    assetId: z.string().uuid().nullable(),
    x: z.number().min(-50).max(150),
    y: z.number().min(-50).max(150),
    w: z.number().min(1).max(200),
    opacity: z.number().min(0).max(1),
    behind: z.boolean().optional(),
    fill: z.boolean().optional(),
  }),
  z.object({
    id: z.string().max(40),
    name: z.string().max(60),
    hidden: z.boolean().optional(),
    protect: z.boolean().optional(),
    type: z.literal("qr"),
    x: z.number().min(0).max(100),
    y: z.number().min(0).max(100),
    size: z.number().min(8).max(80),
    cell: z.boolean().optional(),
    style: z.enum(["classic", "dots", "rounded"]),
    logoAssetId: z.string().uuid().nullable(),
    inverse: z.boolean(),
    label: z.string().max(60),
    cardColor: Hex,
    textColor: Hex,
  }),
  z.object({
    id: z.string().max(40),
    name: z.string().max(60),
    hidden: z.boolean().optional(),
    protect: z.boolean().optional(),
    type: z.literal("dim"),
    amount: z.number().min(0).max(0.95),
    mode: z.enum(["even", "bottom", "top", "center"]),
  }),
  z.object({
    id: z.string().max(40),
    name: z.string().max(60),
    hidden: z.boolean().optional(),
    protect: z.boolean().optional(),
    type: z.literal("zone"),
    x: z.number().min(0).max(100),
    y: z.number().min(0).max(100),
    w: z.number().min(1).max(100),
    h: z.number().min(1).max(100),
  }),
  z.object({
    id: z.string().max(40),
    name: z.string().max(60),
    hidden: z.boolean().optional(),
    protect: z.boolean().optional(),
    type: z.literal("gradient"),
    kind: z.enum(["linear", "radial"]),
    angle: z.number().min(0).max(360),
    from: Hex,
    fromOpacity: z.number().min(0).max(1),
    to: Hex,
    toOpacity: z.number().min(0).max(1),
    start: z.number().min(0).max(100),
    end: z.number().min(0).max(100),
    behind: z.boolean().optional(),
  }),
  z.object({
    id: z.string().max(40),
    name: z.string().max(60),
    hidden: z.boolean().optional(),
    protect: z.boolean().optional(),
    type: z.literal("countdown"),
    mode: z.enum(["time", "timer"]).optional(),
    target: z.iso.datetime({ offset: true }).nullable(),
    timerSeconds: z.number().int().min(5).max(24 * 3600).optional(),
    label: z.string().max(80),
    endText: z.string().max(120),
    endMinutes: z.number().int().min(0).max(24 * 60),
    showMinutes: z.number().int().min(0).max(7 * 24 * 60).optional(),
    style: z.enum(["clock", "units"]),
    font: z.string().max(60),
    size: z.number().min(1).max(60),
    weight: z.number().int().min(100).max(900),
    color: Hex,
    shadow: z.boolean(),
    card: z.boolean(),
    cardColor: Hex,
    cardOpacity: z.number().min(0).max(1),
    align: z.enum(["left", "center", "right"]),
    x: z.number().min(-20).max(120),
    y: z.number().min(-20).max(120),
  }),
]);
const DesignSchema = z.object({ background: Hex, gap: z.number().min(0).max(3), radius: z.number().min(0).max(30), layers: z.array(Layer).max(30) });

export async function saveDesignDraft(design: Design) {
  return run("admin", async (me) => {
    const d = DesignSchema.parse(design) as Design;
    await updateSetting(me.eventId, "design", (cur) => ({ ...cur, draft: d }));
  });
}

export async function publishDesign(design: Design) {
  return run(
    "admin",
    async (me) => {
      const d = DesignSchema.parse(design) as Design;
      const next = await updateSetting(me.eventId, "design", (cur) => ({ draft: d, published: d, publishedVersion: cur.publishedVersion + 1, publishedAt: new Date().toISOString() }));
      await bumpManifest(me.eventId);
      return next.publishedVersion;
    },
    ["/account/design"],
  );
}

// ---------------- motion ----------------

const Sliders = z.object({
  swapEvery: z.number().min(0.1).max(60),
  jitter: z.number().min(0).max(0.49),
  maxChanging: z.number().min(0.01).max(1),
  hold: z.number().min(0).max(120),
  speed: z.number().min(0.1).max(5),
  whiten: z.number().min(0).max(10),
  emptyMin: z.number().min(0).max(10),
  emptyMax: z.number().min(0).max(10),
  slide: z.number().min(0.05).max(10),
  slideFrom: z.number().min(0).max(3),
  fadeIn: z.number().min(0).max(1),
  tilt: z.number().min(0).max(45),
  settle: z.number().min(0.5).max(2),
  vary: z.number().min(0).max(0.9),
  cols: z.number().int().min(1).max(24),
  rows: z.number().int().min(1).max(16),
});

const Fall = z.object({
  speed: z.number().min(0.2).max(4),
  grow: z.number().min(1).max(5),
  hold: z.number().min(1).max(60),
  maxAtOnce: z.number().int().min(1).max(6),
  tilt: z.number().min(0).max(15),
  caption: z.boolean(),
});

export async function saveMotion(input: Omit<MotionSettings, "version">) {
  return run(
    "admin",
    async (me) => {
      const sliders = Sliders.parse(input.sliders);
      const custom = z.array(z.object({ id: z.string().max(40), name: z.string().max(60), code: z.string().max(20000) })).max(30).parse(input.custom);
      for (const c of custom) {
        const r = checkEffect(c.code);
        if (!r.ok) throw new HttpError(400, `"${c.name}" has a problem: ${r.errors[0].message}`);
        c.name = r.doc.name;
      }
      const effectId = z.string().max(40).parse(input.effectId);
      if (effectId !== "builtin" && !custom.some((c) => c.id === effectId)) throw new HttpError(400, "Pick an effect that exists.");
      const params = z.record(z.string(), z.record(z.string(), z.number())).parse(input.params);
      const cur = await getSetting(me.eventId, "motion");
      let layout = z.enum(["grid", "fall"]).parse(input.layout ?? "grid");
      // an effect with a `layout` block is a flowing wall, so it always plays on the "Falling photos" style
      const chosen = custom.find((c) => c.id === effectId);
      if (chosen) {
        const r = checkEffect(chosen.code);
        if (r.ok && r.doc.layout) layout = "fall";
      }
      const fall = Fall.parse(input.fall ?? DEFAULT_FALL);
      const next: MotionSettings = { layout, fall, preset: String(input.preset).slice(0, 40), sliders, effectId, custom, params, version: cur.version + 1 };
      await setSetting(me.eventId, "motion", next);
      await bumpManifest(me.eventId);
      return next.version;
    },
    ["/account/motion"],
  );
}

// ---------------- walls ----------------

function wallKey() {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return Array.from(crypto.randomBytes(6), (b) => alphabet[b % alphabet.length]).join("");
}

export async function createWall(name: string) {
  return run(
    "admin",
    async (me) => {
      const clean = z.string().trim().min(1).max(60).parse(name);
      const existing = await db.select({ id: walls.id }).from(walls).where(eq(walls.eventId, me.eventId));
      if (existing.length >= 10) throw new HttpError(400, "That's a lot of walls. Remove one first.");
      const [w] = await db.insert(walls).values({ eventId: me.eventId, name: clean, key: wallKey(), primary: existing.length === 0 }).returning();
      publish({ eventId: me.eventId, type: "walls" });
      return w.key;
    },
    ["/account", "/account/walls"],
  );
}

export async function updateWall(id: string, input: { name?: string; cols?: number | null; rows?: number | null; showQr?: boolean; primary?: boolean }) {
  return run(
    "admin",
    async (me) => {
      const v = z
        .object({
          name: z.string().trim().min(1).max(60).optional(),
          cols: z.number().int().min(1).max(24).nullable().optional(),
          rows: z.number().int().min(1).max(16).nullable().optional(),
          showQr: z.boolean().optional(),
          primary: z.boolean().optional(),
        })
        .parse(input);
      const wid = z.string().uuid().parse(id);
      const mine = and(eq(walls.eventId, me.eventId), eq(walls.id, wid));
      if (!(await db.query.walls.findFirst({ where: mine, columns: { id: true } }))) throw new HttpError(404, "That wall is gone.");
      if (v.primary) await db.update(walls).set({ primary: false }).where(and(eq(walls.eventId, me.eventId), ne(walls.id, wid)));
      await db.update(walls).set(v).where(mine);
      await bumpManifest(me.eventId);
      publish({ eventId: me.eventId, type: "walls" });
    },
    ["/account/walls"],
  );
}

export async function newWallKey(id: string) {
  return run(
    "admin",
    async (me) => {
      const key = wallKey();
      await db
        .update(walls)
        .set({ key })
        .where(and(eq(walls.eventId, me.eventId), eq(walls.id, z.string().uuid().parse(id))));
      publish({ eventId: me.eventId, type: "walls" });
      return key;
    },
    ["/account/walls"],
  );
}

export async function deleteWall(id: string) {
  return run(
    "admin",
    async (me) => {
      await db.delete(walls).where(and(eq(walls.eventId, me.eventId), eq(walls.id, z.string().uuid().parse(id))));
      publish({ eventId: me.eventId, type: "walls" });
    },
    ["/account", "/account/walls"],
  );
}

export async function forceResync(id: string | null) {
  return run(
    "admin",
    async (me) => {
      const now = new Date();
      if (id)
        await db
          .update(walls)
          .set({ resyncAt: now })
          .where(and(eq(walls.eventId, me.eventId), eq(walls.id, z.string().uuid().parse(id))));
      else await db.update(walls).set({ resyncAt: now }).where(eq(walls.eventId, me.eventId));
      await bumpManifest(me.eventId);
      publish({ eventId: me.eventId, type: "resync", wallId: id });
    },
    ["/account", "/account/walls"],
  );
}

// ---------------- pubmat ----------------

export async function savePubmat(input: PubmatSettings) {
  return run(
    "admin",
    async (me) => {
      const v = z
        .object({
          assetId: z.string().uuid().nullable(),
          tallAssetId: z.string().uuid().nullable(),
          fit: z.enum(["contain", "cover"]),
          backdrop: z.enum(["blur", "color"]),
          color: Hex,
        })
        .parse(input);
      const ids = [v.assetId, v.tallAssetId].filter((x): x is string => !!x);
      if (ids.length) {
        const found = await db
          .select({ id: assets.id })
          .from(assets)
          .where(and(eq(assets.eventId, me.eventId), inArray(assets.id, ids), eq(assets.kind, "image")));
        if (found.length !== new Set(ids).size) throw new HttpError(400, "Pick an image uploaded to this event.");
      }
      await setSetting(me.eventId, "pubmat", v);
      // nothing left to show: the walls go back to the photos
      if (!ids.length) await updateSetting(me.eventId, "live", (cur) => ({ ...cur, pubmat: null }));
      await bumpManifest(me.eventId);
    },
    ["/account/walls"],
  );
}

/** Switch every wall to the pubmat, or back to the photos. */
export async function showPubmatOnWalls(show: boolean) {
  return run("admin", async (me) => await setPubmatLive(me.eventId, !!show), ["/account/walls"]);
}

// ---------------- assets ----------------

export async function deleteAsset(id: string) {
  return run(
    "admin",
    async (me) => {
      const [a] = await db
        .delete(assets)
        .where(and(eq(assets.eventId, me.eventId), eq(assets.id, z.string().uuid().parse(id))))
        .returning();
      if (a) await storage().delete(a.key).catch(() => {});
      if (a) {
        // the pubmat forgets a deleted image (and the walls go back to the photos if nothing is left)
        const p = await getSetting(me.eventId, "pubmat");
        if (p.assetId === a.id || p.tallAssetId === a.id) {
          const next = await updateSetting(me.eventId, "pubmat", (cur) => ({
            ...cur,
            assetId: cur.assetId === a.id ? null : cur.assetId,
            tallAssetId: cur.tallAssetId === a.id ? null : cur.tallAssetId,
          }));
          if (!next.assetId && !next.tallAssetId) await updateSetting(me.eventId, "live", (cur) => ({ ...cur, pubmat: null }));
        }
      }
      await bumpManifest(me.eventId);
    },
    ["/account/design", "/account/guest", "/account/walls"],
  );
}

// ---------------- team ----------------

/** Someone on this organization's team (never a person from another team). */
async function teamMember(organizationId: string, userId: string) {
  const id = z.string().max(60).parse(userId);
  const m = await memberRow(organizationId, id);
  const u = m && (await db.query.user.findFirst({ where: eq(user.id, id) }));
  if (!m || !u) throw new HttpError(404, "That person isn't on this team.");
  return { ...u, memberId: m.id, role: m.role };
}

/** An owner can only change the password of someone who is on no other team (see onlyOnThisTeam). */
async function ownAccountOnly(organizationId: string, u: { id: string; platformAdmin: boolean }) {
  if (!(await onlyOnThisTeam(organizationId, u.id, u.platformAdmin)))
    throw new HttpError(403, "They're also on another team, so only they can change their password.");
}

/**
 * Add someone to this organization's team (they work on all of its events). With a password they
 * can sign in at once; without one, the answer holds an invite link they open to choose their own.
 * Someone who already has an account keeps their password and just gets this team added.
 */
export async function addTeamMember(input: { name: string; email: string; password?: string; role: Role }) {
  return run(
    "owner",
    async (me): Promise<{ invite: InviteLink | null; existing: boolean }> => {
      const v = z
        .object({
          name: z.string().trim().min(1).max(60),
          email: z.email().max(200),
          password: z.string().max(256).optional().transform((p) => (p ? p : null)),
          role: z.enum(["admin", "moderator"]),
        })
        .parse(input);
      const found = await db.query.user.findFirst({ where: eq(user.email, v.email.trim().toLowerCase()) });
      if (found) {
        await addMember(me.organizationId, found.id, v.role);
        if (await hasPassword(found.id)) return { invite: null, existing: true };
        return { invite: await createInvite(found.id, me.email, me.organizationId), existing: false };
      }
      if (v.password && v.password.length < 10) throw new HttpError(400, "Use a password of at least 10 characters, or leave it empty to send an invite link.");
      const created = await createAccount(v);
      try {
        await addMember(me.organizationId, created.id, v.role);
      } catch (e) {
        await db.delete(user).where(eq(user.id, created.id));
        throw e;
      }
      return { invite: v.password ? null : await createInvite(created.id, me.email, me.organizationId), existing: false };
    },
    ["/account/team"],
  );
}

export async function setTeamRole(userId: string, role: Role) {
  return run(
    "owner",
    async (me) => {
      if (userId === me.id) throw new HttpError(400, "You can't change your own role.");
      const u = await teamMember(me.organizationId, userId);
      await db.update(member).set({ role: z.enum(["owner", "admin", "moderator"]).parse(role) }).where(eq(member.id, u.memberId));
    },
    ["/account/team"],
  );
}

export async function removeTeamMember(userId: string) {
  return run(
    "owner",
    async (me) => {
      if (userId === me.id) throw new HttpError(400, "You can't remove yourself.");
      const u = await teamMember(me.organizationId, userId);
      const alone = await onlyOnThisTeam(me.organizationId, u.id, u.platformAdmin);
      await db.delete(member).where(eq(member.id, u.memberId));
      // someone on no other team (and not a platform admin) has nothing left to sign in to
      if (alone) await db.delete(user).where(eq(user.id, u.id));
    },
    ["/account/team"],
  );
}

export async function resetTeamPassword(userId: string, password: string) {
  return run(
    "owner",
    async (me) => {
      const u = await teamMember(me.organizationId, userId);
      await ownAccountOnly(me.organizationId, u);
      await setPassword(u.id, z.string().min(10).max(256).parse(password));
    },
    ["/account/team"],
  );
}

/** A fresh invite link for a team member (replaces any earlier one). */
export async function teamInviteLink(userId: string) {
  return run(
    "owner",
    async (me) => {
      const u = await teamMember(me.organizationId, userId);
      // an invite link sets a password, so the same rule applies once they have one
      if (await hasPassword(u.id)) await ownAccountOnly(me.organizationId, u);
      return createInvite(u.id, me.email, me.organizationId);
    },
    ["/account/team"],
  );
}

// ---------------- exports ----------------

export async function requestExport(kind: "zip" | "mp4" | "recap", options: Record<string, unknown>) {
  return run(
    "admin",
    async (me) => {
      const k = z.enum(["zip", "mp4", "recap"]).parse(kind);
      const opts =
        k === "zip"
          ? z.object({ guests: z.boolean(), roster: z.boolean(), hidden: z.boolean() }).parse(options)
          : k === "recap"
            ? z.object({ size: RecapSize }).parse(options)
          : z
              .object({
                length: z.enum(["all", "180", "60", "30"]),
                size: z.enum(["1920x1080", "3840x2160", "1080x1920"]),
                guests: z.boolean(),
                roster: z.boolean(),
              })
              .parse(options);
      const busy = await db.query.exportsTable.findFirst({
        where: and(eq(exportsTable.eventId, me.eventId), eq(exportsTable.kind, k), inArray(exportsTable.status, ["queued", "running"])),
      });
      if (busy) throw new HttpError(409, "One is already being prepared.");
      const [row] = await db.insert(exportsTable).values({ eventId: me.eventId, kind: k, options: opts, requestedBy: me.email }).returning();
      publish({ eventId: me.eventId, type: "exports" });
      if (k === "zip") {
        const { runZipExport } = await import("@/lib/exports");
        void runZipExport(row.id);
      }
      return row.id;
    },
    ["/account", "/account/recap"],
  );
}

// ---------------- recap (same-day edit) ----------------

export async function saveRecap(recap: RecapSettings) {
  return run(
    "admin",
    async (me) => {
      const parsed = RecapSchema.parse(recap);
      const next = await updateSetting(me.eventId, "recap", (cur) => ({ ...parsed, version: cur.version + 1 }));
      return next.version;
    },
    ["/account/recap"],
  );
}

/** Play the saved recap on every wall (after a short lead), or stop it. */
export async function playRecapOnWalls(play: boolean) {
  return run("admin", async (me) => await setRecapLive(me.eventId, !!play), ["/account/recap"]);
}

export async function deleteExport(id: string) {
  return run(
    "admin",
    async (me) => {
      const [row] = await db
        .delete(exportsTable)
        .where(and(eq(exportsTable.eventId, me.eventId), eq(exportsTable.id, z.string().uuid().parse(id))))
        .returning();
      if (row?.key) await storage().delete(row.key).catch(() => {});
      publish({ eventId: me.eventId, type: "exports" });
    },
    ["/account", "/account/recap"],
  );
}

export async function setAutoApprove(on: boolean) {
  return run("moderator", async (me) => void (await updateSetting(me.eventId, "guest", (g) => ({ ...g, autoApprove: !!on }))), ["/account/photos", "/account/guest"]);
}
