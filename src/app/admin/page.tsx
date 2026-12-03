import type { Metadata } from "next";
import { asc, count, eq, max } from "drizzle-orm";
import { EventsManager, type EventSummary } from "@/components/platform/events-manager";
import { db } from "@/db";
import { events, photos, settings, user, walls } from "@/db/schema";
import type { Role } from "@/lib/auth";
import { appUrl } from "@/lib/env";
import { homeEvent } from "@/lib/events";
import { requirePlatformPage } from "@/lib/session";

export const metadata: Metadata = { title: "Events" };
export const dynamic = "force-dynamic";

/** Platform admin: every event on this deployment, and provisioning new ones. */
export default async function PlatformPage() {
  const me = await requirePlatformPage();
  const [rows, people, photoCounts, wallStats, onboarding, home, own] = await Promise.all([
    db.select().from(events).orderBy(asc(events.createdAt)),
    db.select({ id: user.id, name: user.name, email: user.email, role: user.role, eventId: user.eventId }).from(user).orderBy(asc(user.createdAt)),
    db.select({ eventId: photos.eventId, source: photos.source, n: count() }).from(photos).groupBy(photos.eventId, photos.source),
    db.select({ eventId: walls.eventId, n: count(), lastSeen: max(walls.lastSeenAt) }).from(walls).groupBy(walls.eventId),
    db.select({ eventId: settings.eventId, value: settings.value }).from(settings).where(eq(settings.key, "onboarding")),
    homeEvent(),
    db.query.user.findFirst({ where: eq(user.id, me.id), columns: { eventId: true } }),
  ]);
  const list: EventSummary[] = rows.map((e) => {
    const pc = photoCounts.filter((p) => p.eventId === e.id);
    const ws = wallStats.find((w) => w.eventId === e.id);
    const ob = onboarding.find((o) => o.eventId === e.id)?.value as { completedAt?: string | null } | undefined;
    return {
      id: e.id,
      name: e.name,
      slug: e.slug,
      createdAt: e.createdAt.getTime(),
      disabled: !!e.disabledAt,
      home: home?.id === e.id,
      mine: own?.eventId === e.id,
      setUp: !!ob?.completedAt,
      guestPhotos: pc.find((p) => p.source === "guest")?.n ?? 0,
      rosterPhotos: pc.find((p) => p.source === "roster")?.n ?? 0,
      walls: ws?.n ?? 0,
      lastWallSeen: ws?.lastSeen ? new Date(ws.lastSeen).getTime() : null,
      team: people.filter((p) => p.eventId === e.id).map((p) => ({ id: p.id, name: p.name, email: p.email, role: p.role as Role })),
    };
  });
  return <EventsManager events={list} me={{ name: me.name, actingAs: me.actingAs ? me.eventId : null }} appUrl={appUrl()} />;
}
