"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import type { Me } from "@/lib/session";
import { EventSwitcher, type SwitcherEvent } from "./event-switcher";

const ITEMS: { href: string; label: string; min: Me["role"] }[] = [
  { href: "/account", label: "Overview", min: "moderator" },
  { href: "/account/photos", label: "Photos", min: "moderator" },
  { href: "/account/design", label: "Design", min: "admin" },
  { href: "/account/motion", label: "Motion & timing", min: "admin" },
  { href: "/account/guest", label: "Guest page", min: "admin" },
  { href: "/account/walls", label: "Walls", min: "admin" },
  { href: "/account/recap", label: "Recap video", min: "admin" },
  { href: "/account/landing", label: "Landing page", min: "admin" },
  { href: "/account/team", label: "Team", min: "owner" },
  { href: "/account/settings", label: "Event settings", min: "admin" },
];
const RANK = { moderator: 1, admin: 2, owner: 3 } as const;

export function AdminNav({ me, eventName, events, pending: initialPending }: { me: Me; eventName: string; events: SwitcherEvent[]; pending: number }) {
  const path = usePathname();
  const router = useRouter();
  const [pending, setPending] = useState(initialPending);

  const [prevInitial, setPrevInitial] = useState(initialPending);
  if (prevInitial !== initialPending) {
    setPrevInitial(initialPending);
    setPending(initialPending);
  }
  useEffect(() => {
    const es = new EventSource("/api/admin/events");
    es.onmessage = (m) => {
      try {
        const e = JSON.parse(m.data);
        if (e.type === "queue") setPending(e.pending);
      } catch {}
    };
    return () => es.close();
  }, []);

  const active = (href: string) => (href === "/account" ? path === "/account" : path.startsWith(href));
  return (
    <nav aria-label="Admin" className="print:hidden flex shrink-0 flex-col gap-1 border-b bg-background px-3.5 py-4 md:sticky md:top-0 md:h-dvh md:w-60 md:border-r md:border-b-0 md:py-5">
      <div className="flex flex-col px-2 pb-4">
        <strong className="text-sm">Live Photo Wall</strong>
        <EventSwitcher current={me.eventId ?? ""} currentName={eventName} events={events} />
      </div>
      <div className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
        {ITEMS.filter((i) => RANK[me.role] >= RANK[i.min]).map((i) => (
          <Link
            key={i.href}
            href={i.href}
            className={cn(
              "flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-sm whitespace-nowrap hover:bg-accent",
              active(i.href) && "bg-accent font-semibold",
            )}
          >
            {i.label}
            {i.href === "/account/photos" && pending > 0 && <Badge>{pending}</Badge>}
          </Link>
        ))}
      </div>
      <div className="hidden grow md:block" />
      <div className="flex gap-1 md:flex-col">
        {me.platformAdmin && (
          <Link href="/admin" className="rounded-md px-2.5 py-2 text-sm hover:bg-accent">
            All events
          </Link>
        )}
        <Link href="/account/help" className={cn("rounded-md px-2.5 py-2 text-sm hover:bg-accent", active("/account/help") && "bg-accent font-semibold")}>
          Help &amp; docs
        </Link>
        <div className="flex items-center justify-between gap-2 px-2.5 pt-3">
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-xs font-medium">{me.name}</span>
            <span className="text-xs text-muted-foreground capitalize">{me.role}</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={async () => {
              await authClient.signOut();
              router.replace("/sign-in");
            }}
          >
            Sign out
          </Button>
        </div>
      </div>
    </nav>
  );
}
