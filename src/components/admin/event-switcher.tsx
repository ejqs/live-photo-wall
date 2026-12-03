"use client";

import { CheckIcon, ChevronsUpDownIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { switchEvent } from "@/app/account/switch-actions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";

export type SwitcherEvent = { id: string; name: string; disabled: boolean; organizationId: string; organizationName: string };

/** The open event's name; a menu of the other events when you're on more than one. */
export function EventSwitcher({ current, currentName, events }: { current: string; currentName: string; events: SwitcherEvent[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  if (events.length < 2) return <span className="truncate text-xs text-muted-foreground">{currentName}</span>;
  const orgs = [...new Map(events.map((e) => [e.organizationId, e.organizationName])).entries()];
  const byOrg = (orgId: string) => events.filter((e) => e.organizationId === orgId);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="-mx-2 mt-0.5 flex min-w-0 items-center justify-between gap-1 rounded-md px-2 py-1 text-left text-xs text-muted-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        aria-label={`Switch event (now ${currentName})`}
      >
        <span className="truncate">{currentName}</span>
        {pending ? <Spinner className="size-3.5" /> : <ChevronsUpDownIcon className="size-3.5 shrink-0" />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        {orgs.map(([orgId, orgName], i) => (
          <DropdownMenuGroup key={orgId}>
            {i > 0 && <DropdownMenuSeparator />}
            {/* an organization with one event of the same name (how existing events were moved over) needs no label */}
            {orgs.length > 1 && !(byOrg(orgId).length === 1 && byOrg(orgId)[0].name === orgName) && (
              <DropdownMenuLabel className="text-xs text-muted-foreground">{orgName}</DropdownMenuLabel>
            )}
            {byOrg(orgId).map((e) => (
                <DropdownMenuItem
                  key={e.id}
                  disabled={pending}
                  onSelect={() =>
                    e.id !== current &&
                    start(async () => {
                      const r = await switchEvent(e.id);
                      if (r.error) return void toast.error(r.error);
                      router.push("/account");
                      router.refresh();
                    })
                  }
                >
                  <span className="truncate">{e.name}</span>
                  {e.disabled && <span className="text-xs text-muted-foreground">off</span>}
                  {e.id === current && <CheckIcon className="ml-auto" />}
                </DropdownMenuItem>
              ))}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
