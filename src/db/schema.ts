import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  primaryKey,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { organization } from "./auth-schema";

export * from "./auth-schema";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

/**
 * An event space. Everything below (settings, photos, walls, guests, ...) belongs to exactly one event,
 * and every query is scoped by `event_id`. Events are created by a platform admin on /admin.
 * Each event belongs to one organization, whose team (`member`) works on all of its events.
 */
export const events = pgTable("events", {
  id: id(),
  organizationId: text("organization_id")
    .notNull()
    .references(() => organization.id, { onDelete: "restrict" }),
  /** Public address of the event page: /e/<slug> */
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  /** Turned off by a platform admin: hosts can't sign in, walls and guest links stop working. */
  disabledAt: timestamp("disabled_at", { withTimezone: true }),
  createdBy: text("created_by"),
  createdAt: createdAt(),
});

const eventId = () =>
  text("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" });

/** One-time links a new host (or a team member) opens to choose their password. Only the sha256 of the token is stored. */
export const invites = pgTable(
  "invites",
  {
    id: id(),
    tokenHash: text("token_hash").notNull().unique(),
    userId: text("user_id").notNull(),
    /** The organization they were invited to, shown on the invite page. */
    organizationId: text("organization_id"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdBy: text("created_by"),
    createdAt: createdAt(),
  },
  (t) => [index("invites_user_idx").on(t.userId)],
);

/** Key/value settings. Each key holds one JSON document (see src/lib/settings.ts). */
export const settings = pgTable(
  "settings",
  {
    eventId: eventId(),
    key: text("key").notNull(),
    value: jsonb("value").notNull(),
    version: integer("version").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.eventId, t.key] })],
);

/** People who uploaded from the guest page. The id lives in an httpOnly cookie. */
export const guests = pgTable(
  "guests",
  {
    id: id(),
    eventId: eventId(),
    name: text("name").notNull(),
    blocked: boolean("blocked").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("guests_event_idx").on(t.eventId)],
);

export type PhotoSource = "guest" | "roster";
export type PhotoStatus = "pending" | "approved" | "rejected";

export const photos = pgTable(
  "photos",
  {
    id: id(),
    eventId: eventId(),
    source: text("source").$type<PhotoSource>().notNull(),
    status: text("status").$type<PhotoStatus>().notNull().default("pending"),
    /** Taken off the wall (still kept for exports). Undo by clearing it. */
    removedAt: timestamp("removed_at", { withTimezone: true }),
    guestId: text("guest_id").references(() => guests.id, { onDelete: "set null" }),
    guestName: text("guest_name"),
    caption: text("caption"),
    originalCaption: text("original_caption"),
    fileName: text("file_name"),
    /** sha256 of the cleaned full-size JPEG; also the storage key stem. */
    hash: text("hash").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    bytes: integer("bytes").notNull(),
    takenAt: timestamp("taken_at", { withTimezone: true }),
    takenAtSource: text("taken_at_source").$type<"exif" | "upload">(),
    camera: text("camera"),
    /** Roster play order (file-name order) */
    sortKey: text("sort_key"),
    createdAt: createdAt(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decidedBy: text("decided_by"),
    firstShownAt: timestamp("first_shown_at", { withTimezone: true }),
    showCount: integer("show_count").notNull().default(0),
    filesDeletedAt: timestamp("files_deleted_at", { withTimezone: true }),
  },
  (t) => [
    index("photos_event_status_idx").on(t.eventId, t.status, t.source),
    index("photos_guest_idx").on(t.guestId),
    index("photos_hash_idx").on(t.hash),
    uniqueIndex("photos_roster_hash_idx").on(t.eventId, t.hash).where(sql`${t.source} = 'roster'`),
  ],
);

/** Uploaded fonts, PNG overlays and logos. */
export const assets = pgTable(
  "assets",
  {
    id: id(),
    eventId: eventId(),
    kind: text("kind").$type<"font" | "image" | "audio">().notNull(),
    name: text("name").notNull(),
    key: text("key").notNull(),
    mime: text("mime").notNull(),
    width: integer("width"),
    height: integer("height"),
    bytes: integer("bytes").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("assets_event_idx").on(t.eventId)],
);

/** Guest upload links. Rotating creates a new one and lets the old one expire after a grace period. */
export const guestLinks = pgTable(
  "guest_links",
  {
    slug: text("slug").primaryKey(),
    eventId: eventId(),
    createdAt: createdAt(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
  },
  (t) => [index("guest_links_event_idx").on(t.eventId)],
);

/** A display (LED wall, lobby screen). Paired with a short key. */
export const walls = pgTable(
  "walls",
  {
    id: id(),
    eventId: eventId(),
    name: text("name").notNull(),
    key: text("key").notNull().unique(),
    primary: boolean("primary").notNull().default(false),
    cols: integer("cols"),
    rows: integer("rows"),
    showQr: boolean("show_qr").notNull().default(true),
    resyncAt: timestamp("resync_at", { withTimezone: true }),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    status: jsonb("status").$type<WallStatus>(),
    createdAt: createdAt(),
  },
  (t) => [index("walls_event_idx").on(t.eventId)],
);

export type WallStatus = {
  manifestVersion: number;
  cached: number;
  total: number;
  width: number;
  height: number;
  userAgent: string;
  online: boolean;
  installed: boolean;
  wakeLock: boolean;
  swaps: number;
  warning?: string | null;
};

/** Fast lane: a wall promises to show a newly approved photo in a given cell at a given time. */
export const reservations = pgTable(
  "reservations",
  {
    id: id(),
    photoId: text("photo_id")
      .notNull()
      .references(() => photos.id, { onDelete: "cascade" }),
    wallId: text("wall_id")
      .notNull()
      .references(() => walls.id, { onDelete: "cascade" }),
    row: integer("row").notNull(),
    col: integer("col").notNull(),
    rows: integer("rows").notNull(),
    cols: integer("cols").notNull(),
    showAt: timestamp("show_at", { withTimezone: true }).notNull(),
    holdSeconds: real("hold_seconds").notNull().default(10),
    createdAt: createdAt(),
  },
  (t) => [index("reservations_photo_idx").on(t.photoId)],
);

export type ExportKind = "zip" | "mp4" | "recap";
export type ExportStatus = "queued" | "running" | "done" | "failed";

export const exportsTable = pgTable(
  "exports",
  {
    id: id(),
    eventId: eventId(),
    kind: text("kind").$type<ExportKind>().notNull(),
    status: text("status").$type<ExportStatus>().notNull().default("queued"),
    options: jsonb("options").$type<Record<string, unknown>>().notNull().default({}),
    progress: real("progress").notNull().default(0),
    key: text("key"),
    bytes: bigint("bytes", { mode: "number" }),
    error: text("error"),
    requestedBy: text("requested_by"),
    createdAt: createdAt(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
  },
  (t) => [index("exports_event_idx").on(t.eventId)],
);

/** Log of photos taken off the wall from the stats screen or admin, for undo and audit. */
export const removals = pgTable("removals", {
  id: id(),
  photoId: text("photo_id")
    .notNull()
    .references(() => photos.id, { onDelete: "cascade" }),
  by: text("by").notNull(),
  undoneAt: timestamp("undone_at", { withTimezone: true }),
  createdAt: createdAt(),
});
