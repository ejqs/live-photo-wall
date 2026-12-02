import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { eventById } from "@/lib/events";
import { inviteFor } from "@/lib/invites";
import { InviteForm } from "./invite-form";

export const metadata: Metadata = { title: "Set up your account", robots: { index: false } };
export const dynamic = "force-dynamic";

/** A host or team member opens their invite link and chooses a password. */
export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const row = await inviteFor(token);
  const ev = row?.user.eventId ? await eventById(row.user.eventId) : null;
  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted/40 p-4">
      {row ? (
        <InviteForm token={token} name={row.user.name} email={row.user.email} eventName={ev?.name ?? null} role={row.user.role} />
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
