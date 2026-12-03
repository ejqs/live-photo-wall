import type { Metadata } from "next";
import { asc, eq, inArray } from "drizzle-orm";
import { PageHeader } from "@/components/admin/page-header";
import { TeamManager } from "@/components/admin/team-manager";
import { db } from "@/db";
import { events, member, organization, user } from "@/db/schema";
import { asRole } from "@/lib/orgs";
import { requirePage } from "@/lib/session";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage() {
  const me = await requirePage("owner");
  const [rows, org, evs] = await Promise.all([
    db
      .select({ id: user.id, name: user.name, email: user.email, platformAdmin: user.platformAdmin, role: member.role, createdAt: member.createdAt })
      .from(member)
      .innerJoin(user, eq(user.id, member.userId))
      .where(eq(member.organizationId, me.organizationId))
      .orderBy(asc(member.createdAt)),
    db.query.organization.findFirst({ where: eq(organization.id, me.organizationId) }),
    db.select({ name: events.name }).from(events).where(eq(events.organizationId, me.organizationId)).orderBy(asc(events.createdAt)),
  ]);
  // people who are also on another team: only they can change their own password
  const elsewhere = rows.length
    ? new Set(
        (await db.select({ userId: member.userId, org: member.organizationId }).from(member).where(inArray(member.userId, rows.map((r) => r.id))))
          .filter((m) => m.org !== me.organizationId)
          .map((m) => m.userId),
      )
    : new Set<string>();
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Team" />
      <TeamManager
        meId={me.id}
        organizationName={org?.name ?? ""}
        eventNames={evs.map((e) => e.name)}
        members={rows.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: asRole(u.role),
          createdAt: u.createdAt.getTime(),
          shared: u.platformAdmin || elsewhere.has(u.id),
        }))}
      />
    </div>
  );
}
