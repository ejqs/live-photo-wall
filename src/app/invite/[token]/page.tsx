import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { events, member } from "@/db/schema";
import { inviteFor } from "@/lib/invites";
import { InviteForm } from "./invite-form";

export const metadata: Metadata = { title: "Set up your account", robots: { index: false } };
export const dynamic = "force-dynamic";

/** A host or team member opens their invite link and chooses a password. */
/** What they're invited to: the event's name when the organization has one event, else the organization's. */
async function inviteContext(userId: string, organizationId: string | null) {
  const mine = await db.query.member.findMany({ where: eq(member.userId, userId) });
  const m = mine.find((x) => x.organizationId === organizationId) ?? mine[0];
  if (!m) return null;
  const [org, evs] = await Promise.all([
    db.query.organization.findFirst({ where: (o, { eq }) => eq(o.id, m.organizationId) }),
    db.select({ name: events.name }).from(events).where(eq(events.organizationId, m.organizationId)).orderBy(asc(events.createdAt)),
  ]);
  return { name: evs.length === 1 ? evs[0].name : (org?.name ?? null), role: m.role };
}

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const row = await inviteFor(token);
  const ctx = row ? await inviteContext(row.user.id, row.invite.organizationId) : null;
  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted/40 p-4">
      {row ? (
        <InviteForm token={token} name={row.user.name} email={row.user.email} eventName={ctx?.name ?? null} role={ctx?.role ?? "moderator"} />
      ) : (
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle className="text-xl">This link doesn&apos;t work anymore</CardTitle>
            <CardDescription>
              Invite links work once and expire after a week. If you already chose a password, sign in. Otherwise ask the person who invited you for a new link.
            </CardDescription>
          </CardHeader>
          <CardFooter>
            <Button asChild className="w-full">
              <Link href="/sign-in">Go to sign in</Link>
            </Button>
          </CardFooter>
        </Card>
      )}
    </main>
  );
}
