"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { openParty } from "@/app/platform/actions";
import { Button } from "@/components/ui/button";

/** Shown while a platform admin has someone else's party open. */
export function ActingAsBar({ eventName }: { eventName: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div role="status" className="sticky top-0 z-30 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-amber-300 px-4 py-1.5 text-sm text-amber-950 print:hidden">
      <span>
        You&apos;re looking at <strong>{eventName}</strong> as its owner. Changes apply to their wall.
      </span>
      <Button
        size="xs"
        variant="outline"
        className="border-amber-950/30 bg-transparent hover:bg-amber-200"
        disabled={pending}
        onClick={() =>
          start(async () => {
            await openParty(null);
            router.push("/platform");
            router.refresh();
          })
        }
      >
        Back to all parties
      </Button>
    </div>
  );
}
