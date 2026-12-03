import type { Metadata } from "next";
import { asc, count, eq, max } from "drizzle-orm";
import { EventsManager, type EventSummary, type OrgSummary } from "@/components/platform/events-manager";
import { db } from "@/db";
import { events, member, organization, photos, settings, user, walls } from "@/db/schema";
import { appUrl } from "@/lib/env";
import { homeEvent } from "@/lib/events";
import { asRole } from "@/lib/orgs";
import { requirePlatformPage } from "@/lib/session";

export const metadata: Metadata = { title: "Events" };
export const dynamic = "force-dynamic";

/** Platform admin: every organization and event on this deployment, and provisioning new ones. */
export default async function PlatformPage() {
  const me = await requirePlatformPage();
  const [orgRows, rows, people, photoCounts, wallStats, onboarding, home] = await Promise.all([
    db.select().from(organization).orderBy(asc(organization.createdAt)),
    db.select().from(events).orderBy(asc(events.createdAt)),
    db
      .select({ id: user.id, name: user.name, email: user.email, role: member.role, organizationId: member.organizationId })
      .from(member)
      .innerJoin(user, eq(user.id, member.userId))
      .orderBy(asc(member.createdAt)),
    db.select({ eventId: photos.eventId, source: photos.source, n: count() }).from(photos).groupBy(photos.eventId, photos.source),
    db.select({ eventId: walls.eventId, n: count(), lastSeen: max(walls.lastSeenAt) }).from(walls).groupBy(walls.eventId),
    db.select({ eventId: settings.eventId, value: settings.value }).from(settings).where(eq(settings.key, "onboarding")),
    homeEvent(),
  ]);
  const myOrgs = new Set(people.filter((p) => p.id === me.id).map((p) => p.organizationId));
  const orgs: OrgSummary[] = orgRows.map((o) => ({
    id: o.id,
    name: o.name,
    createdAt: o.createdAt.getTime(),
    mine: myOrgs.has(o.id),
    events: rows.filter((e) => e.organizationId === o.id).length,
    team: people.filter((p) => p.organizationId === o.id).map((p) => ({ id: p.id, name: p.name, email: p.email, role: asRole(p.role) })),
  }));
  const list: EventSummary[] = rows.map((e) => {
    const pc = photoCounts.filter((p) => p.eventId === e.id);
    const ws = wallStats.find((w) => w.eventId === e.id);
    const ob = onboarding.find((o) => o.eventId === e.id)?.value as { completedAt?: string | null } | undefined;
    return {
      id: e.id,
      name: e.name,
      slug: e.slug,
      organizationId: e.organizationId,
      organizationName: orgRows.find((o) => o.id === e.organizationId)?.name ?? "",
      createdAt: e.createdAt.getTime(),
      disabled: !!e.disabledAt,
      home: home?.id === e.id,
      mine: myOrgs.has(e.organizationId),
      setUp: !!ob?.completedAt,
      guestPhotos: pc.find((p) => p.source === "guest")?.n ?? 0,
      rosterPhotos: pc.find((p) => p.source === "roster")?.n ?? 0,
      walls: ws?.n ?? 0,
      lastWallSeen: ws?.lastSeen ? new Date(ws.lastSeen).getTime() : null,
    };
  });
  return <EventsManager events={list} orgs={orgs} me={{ name: me.name, open: me.eventId, actingAs: me.actingAs }} appUrl={appUrl()} />;
}
