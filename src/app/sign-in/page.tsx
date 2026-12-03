import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMe, hasAnyUser, homeFor } from "@/lib/session";
import { EventOff } from "./event-off";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function SignInPage() {
  const me = await getMe();
  if (me) {
    const home = homeFor(me);
    if (home !== "/sign-in") redirect(home);
  }
  const firstRun = !me && !(await hasAnyUser());
  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted/40 p-4">
      {me ? <EventOff name={me.name} noEvent={!me.eventId} /> : <SignInForm firstRun={firstRun} />}
    </main>
  );
}
