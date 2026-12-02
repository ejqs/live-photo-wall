-- Party spaces ("events"). Everything that used to be global now belongs to one event.
-- Existing data moves into a first event, so walls, guest links and QR codes keep working.
CREATE TABLE "events" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"disabled_at" timestamp with time zone,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "events_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "invites" (
	"id" text PRIMARY KEY NOT NULL,
	"token_hash" text NOT NULL,
	"user_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invites_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE INDEX "invites_user_idx" ON "invites" USING btree ("user_id");--> statement-breakpoint
-- The first event, only when there is something to move into it (a fresh database starts empty).
-- Its creation date is the oldest account's, so it stays the "home" event shown at the root of the domain.
INSERT INTO "events" ("id", "slug", "name", "created_at")
SELECT gen_random_uuid()::text, 'main',
	coalesce((SELECT nullif(trim("value"->>'name'), '') FROM "settings" WHERE "key" = 'event'), 'Your Event'),
	coalesce((SELECT min("created_at") FROM "user"), now())
WHERE EXISTS (SELECT 1 FROM "user") OR EXISTS (SELECT 1 FROM "settings") OR EXISTS (SELECT 1 FROM "photos");--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "event_id" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "platform_admin" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "user" SET "event_id" = (SELECT "id" FROM "events" LIMIT 1);--> statement-breakpoint
-- the existing owner runs the platform
UPDATE "user" SET "platform_admin" = true WHERE "role" = 'owner';--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN "event_id" text;--> statement-breakpoint
ALTER TABLE "exports" ADD COLUMN "event_id" text;--> statement-breakpoint
ALTER TABLE "guest_links" ADD COLUMN "event_id" text;--> statement-breakpoint
ALTER TABLE "guests" ADD COLUMN "event_id" text;--> statement-breakpoint
ALTER TABLE "photos" ADD COLUMN "event_id" text;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "event_id" text;--> statement-breakpoint
ALTER TABLE "walls" ADD COLUMN "event_id" text;--> statement-breakpoint
UPDATE "assets" SET "event_id" = (SELECT "id" FROM "events" LIMIT 1);--> statement-breakpoint
UPDATE "exports" SET "event_id" = (SELECT "id" FROM "events" LIMIT 1);--> statement-breakpoint
UPDATE "guest_links" SET "event_id" = (SELECT "id" FROM "events" LIMIT 1);--> statement-breakpoint
UPDATE "guests" SET "event_id" = (SELECT "id" FROM "events" LIMIT 1);--> statement-breakpoint
UPDATE "photos" SET "event_id" = (SELECT "id" FROM "events" LIMIT 1);--> statement-breakpoint
UPDATE "settings" SET "event_id" = (SELECT "id" FROM "events" LIMIT 1);--> statement-breakpoint
UPDATE "walls" SET "event_id" = (SELECT "id" FROM "events" LIMIT 1);--> statement-breakpoint
-- the existing event was set up before onboarding existed: don't send its hosts through it
INSERT INTO "settings" ("event_id", "key", "value")
SELECT "id", 'onboarding', jsonb_build_object('completedAt', to_jsonb(now()), 'skipped', false, 'checklistHidden', true) FROM "events";--> statement-breakpoint
ALTER TABLE "assets" ALTER COLUMN "event_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "exports" ALTER COLUMN "event_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "guest_links" ALTER COLUMN "event_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "guests" ALTER COLUMN "event_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "photos" ALTER COLUMN "event_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "event_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "walls" ALTER COLUMN "event_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" DROP CONSTRAINT "settings_pkey";--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_event_id_key_pk" PRIMARY KEY("event_id","key");--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exports" ADD CONSTRAINT "exports_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guest_links" ADD CONSTRAINT "guest_links_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guests" ADD CONSTRAINT "guests_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "walls" ADD CONSTRAINT "walls_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
DROP INDEX "photos_status_idx";--> statement-breakpoint
DROP INDEX "photos_roster_hash_idx";--> statement-breakpoint
CREATE INDEX "assets_event_idx" ON "assets" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "exports_event_idx" ON "exports" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "guest_links_event_idx" ON "guest_links" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "guests_event_idx" ON "guests" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "photos_event_status_idx" ON "photos" USING btree ("event_id","status","source");--> statement-breakpoint
CREATE INDEX "photos_hash_idx" ON "photos" USING btree ("hash");--> statement-breakpoint
CREATE INDEX "walls_event_idx" ON "walls" USING btree ("event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "photos_roster_hash_idx" ON "photos" USING btree ("event_id","hash") WHERE "photos"."source" = 'roster';
