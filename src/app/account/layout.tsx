import { redirect } from "next/navigation";
import { getSettings } from "@/lib/settings";
import { pendingCount } from "@/lib/photos";
import { eventsOf } from "@/lib/orgs";
import { requirePage } from "@/lib/session";
import { AdminNav } from "@/components/admin/admin-nav";
import { ActingAsBar } from "@/components/admin/acting-as-bar";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const me = await requirePage("moderator");
  const [s, pending, mine] = await Promise.all([getSettings(me.eventId, ["event", "onboarding"]), pendingCount(me.eventId), eventsOf(me.id)]);
  // a new host goes through setup first (a platform admin opening someone's event doesn't)
  if (me.role === "owner" && !me.actingAs && !s.onboarding.completedAt) redirect("/setup");
  return (
    <div className="flex min-h-dvh flex-col bg-muted/40 print:bg-white">
      {me.actingAs && <ActingAsBar eventName={s.event.name} />}
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <AdminNav me={me} eventName={s.event.name} events={mine.map((e) => ({ id: e.id, name: e.name, disabled: e.disabled, organizationId: e.organizationId, organizationName: e.organizationName }))} pending={pending} />
        <main className="min-w-0 flex-1 px-4 py-6 md:px-9 md:py-7 print:p-0">{children}</main>
      </div>
    </div>
  );
}
