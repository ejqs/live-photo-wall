"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { authClient } from "@/lib/auth-client";

/** Signed in, but the account's event was turned off (or the account has no event). */
export function EventOff({ name, noEvent }: { name: string; noEvent: boolean }) {
  const router = useRouter();
  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle className="text-xl">{noEvent ? "No events yet" : "This event is switched off"}</CardTitle>
        <CardDescription>
          {noEvent
            ? `Hi ${name}, your team doesn't have an event yet. Ask the person who set it up for you to add one.`
            : `Hi ${name}, your photo wall isn't available right now. Ask the person who set it up for you to switch it back on.`}
        </CardDescription>
      </CardHeader>
      <CardFooter>
        <Button
          variant="outline"
          className="w-full"
          onClick={async () => {
            await authClient.signOut();
            router.refresh();
          }}
        >
          Sign out
        </Button>
      </CardFooter>
    </Card>
  );
}
