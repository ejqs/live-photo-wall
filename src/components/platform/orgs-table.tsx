"use client";

import {
  type ColumnDef,
  type ExpandedState,
  type FilterFn,
  flexRender,
  getCoreRowModel,
  getExpandedRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  type SortingState,
  useReactTable,
} from "@tanstack/react-table";
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon, ChevronRightIcon, MoreHorizontalIcon, PlusIcon, SearchIcon, XIcon } from "lucide-react";
import { Fragment, useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { EventSummary, OrgSummary } from "./events-manager";

export type OrgActions = {
  newEvent: (o: OrgSummary) => void;
  addHost: (o: OrgSummary) => void;
  rename: (o: OrgSummary) => void;
  inviteLink: (o: OrgSummary, u: OrgSummary["team"][number]) => void;
  showEvents: (orgId: string) => void;
};

/** Search matches the organization, its events and the people on its team. */
const search =
  (eventsByOrg: Map<string, EventSummary[]>): FilterFn<OrgSummary> =>
  (row, _id, value: string) => {
    const q = value.trim().toLowerCase();
    if (!q) return true;
    const o = row.original;
    return (
      o.name.toLowerCase().includes(q) ||
      (eventsByOrg.get(o.id) ?? []).some((e) => e.name.toLowerCase().includes(q) || e.slug.includes(q)) ||
      o.team.some((t) => t.name.toLowerCase().includes(q) || t.email.toLowerCase().includes(q))
    );
  };

function SortHeader({ label, sorted, onClick, numeric }: { label: string; sorted: false | "asc" | "desc"; onClick: () => void; numeric?: boolean }) {
  const Icon = sorted === "asc" ? ArrowUpIcon : sorted === "desc" ? ArrowDownIcon : ArrowUpDownIcon;
  return (
    <Button variant="ghost" size="sm" className={numeric ? "-mr-2 ml-auto flex" : "-ml-2"} onClick={onClick}>
      {label}
      <Icon className={sorted ? "" : "opacity-40"} />
    </Button>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";

/** Every organization with its events and team. A row opens to show the team and their invite links. */
export function OrgsTable({
  orgs,
  events,
  focus,
  pending,
  actions,
}: {
  orgs: OrgSummary[];
  events: EventSummary[];
  /** an organization to open and highlight (from the events table) */
  focus: string | null;
  pending: boolean;
  actions: OrgActions;
}) {
  const [globalFilter, setGlobalFilter] = useState("");
  const [sorting, setSorting] = useState<SortingState>([{ id: "createdAt", desc: true }]);
  const [expanded, setExpanded] = useState<ExpandedState>(focus ? { [focus]: true } : {});
  const eventsByOrg = useMemo(() => {
    const m = new Map<string, EventSummary[]>();
    for (const e of events) m.set(e.organizationId, [...(m.get(e.organizationId) ?? []), e]);
    return m;
  }, [events]);

  const [prevFocus, setPrevFocus] = useState(focus);
  if (prevFocus !== focus) {
    setPrevFocus(focus);
    if (focus) {
      setGlobalFilter("");
      setExpanded((x) => ({ ...(x === true ? {} : x), [focus]: true }));
    }
  }
  useEffect(() => {
    if (focus) document.getElementById(`org-${focus}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focus]);

  const columns = useMemo<ColumnDef<OrgSummary>[]>(
    () => [
      {
        id: "name",
        accessorKey: "name",
        header: ({ column }) => (
          <SortHeader label="Organization" sorted={column.getIsSorted()} onClick={() => column.toggleSorting(column.getIsSorted() === "asc")} />
        ),
        cell: ({ row }) => {
          const o = row.original;
          return (
            <div className="flex min-w-44 items-center gap-1.5">
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={row.getIsExpanded() ? `Hide ${o.name}'s team` : `Show ${o.name}'s team`}
                aria-expanded={row.getIsExpanded()}
                onClick={row.getToggleExpandedHandler()}
              >
                <ChevronRightIcon className={cn("transition-transform", row.getIsExpanded() && "rotate-90")} />
              </Button>
              <span className="font-medium">{o.name}</span>
              {o.mine && <Badge variant="secondary">Yours</Badge>}
            </div>
          );
        },
      },
      {
        id: "events",
        accessorFn: (o) => o.events,
        header: ({ column }) => <SortHeader label="Events" sorted={column.getIsSorted()} onClick={() => column.toggleSorting(column.getIsSorted() === "asc")} />,
        cell: ({ row: { original: o } }) => {
          const list = eventsByOrg.get(o.id) ?? [];
          if (!list.length) return <span className="text-muted-foreground">No events yet</span>;
          return (
            <button type="button" className="flex max-w-72 flex-col text-left hover:underline" onClick={() => actions.showEvents(o.id)}>
              <span className="truncate">{list.slice(0, 2).map((e) => e.name).join(", ")}</span>
              {list.length > 2 && <span className="text-xs text-muted-foreground">and {list.length - 2} more</span>}
            </button>
          );
        },
      },
      {
        id: "team",
        accessorFn: (o) => o.team.length,
        header: ({ column }) => <SortHeader label="Team" sorted={column.getIsSorted()} onClick={() => column.toggleSorting(column.getIsSorted() === "asc")} />,
        cell: ({ row }) => {
          const t = row.original.team;
          if (!t.length) return <span className="text-muted-foreground">Nobody yet</span>;
          const owners = t.filter((u) => u.role === "owner");
          return (
            <button type="button" className="flex items-center gap-2 text-left" onClick={row.getToggleExpandedHandler()}>
              <span className="flex -space-x-1.5">
                {t.slice(0, 4).map((u) => (
                  <span
                    key={u.id}
                    title={`${u.name} · ${u.role}`}
                    className="flex size-6 items-center justify-center rounded-full border-2 border-background bg-muted text-[10px] font-medium"
                  >
                    {initials(u.name)}
                  </span>
                ))}
              </span>
              <span className="truncate text-muted-foreground">
                {owners[0]?.name ?? t[0].name}
                {t.length > 1 && ` +${t.length - 1}`}
              </span>
            </button>
          );
        },
      },
      {
        id: "createdAt",
        accessorKey: "createdAt",
        header: ({ column }) => <SortHeader label="Created" sorted={column.getIsSorted()} onClick={() => column.toggleSorting(column.getIsSorted() === "asc")} />,
        cell: ({ row: { original: o } }) => (
          <span className="whitespace-nowrap">{new Date(o.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span>
        ),
      },
      {
        id: "actions",
        enableSorting: false,
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row: { original: o } }) => (
          <div className="flex justify-end gap-1">
            <Button size="sm" variant="outline" onClick={() => actions.newEvent(o)}>
              <PlusIcon data-icon="inline-start" />
              Event
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon-sm" variant="ghost" aria-label={`More for ${o.name}`}>
                  <MoreHorizontalIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => actions.addHost(o)}>Add a host</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => actions.rename(o)}>Rename</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ),
      },
    ],
    [actions, eventsByOrg],
  );

  const table = useReactTable({
    data: orgs,
    columns,
    state: { globalFilter, sorting, expanded },
    onGlobalFilterChange: setGlobalFilter,
    onSortingChange: setSorting,
    onExpandedChange: setExpanded,
    globalFilterFn: search(eventsByOrg),
    getRowCanExpand: () => true,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    getRowId: (o) => o.id,
  });
  const shown = table.getFilteredRowModel().rows.length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <InputGroup className="sm:max-w-xs">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            aria-label="Search organizations"
            placeholder="Search organizations, events or people"
            value={globalFilter}
            onChange={(e) => setGlobalFilter(e.target.value)}
          />
          {globalFilter && (
            <InputGroupAddon align="inline-end">
              <InputGroupButton size="icon-xs" aria-label="Clear search" onClick={() => setGlobalFilter("")}>
                <XIcon />
              </InputGroupButton>
            </InputGroupAddon>
          )}
        </InputGroup>
        <span className="text-sm text-muted-foreground sm:ml-auto" aria-live="polite">
          {globalFilter ? `${shown} of ${orgs.length}` : orgs.length} {orgs.length === 1 ? "organization" : "organizations"}
        </span>
      </div>

      <div className="rounded-md border bg-background">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id}>
                {hg.headers.map((h) => (
                  <TableHead key={h.id}>{h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}</TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <Fragment key={row.id}>
                  <TableRow id={`org-${row.id}`} data-state={row.getIsExpanded() ? "selected" : undefined} className={cn(focus === row.id && "bg-primary/5")}>
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>
                    ))}
                  </TableRow>
                  {row.getIsExpanded() && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={columns.length} className="bg-muted/30 p-0">
                        <div className="flex flex-col py-1 pr-3 pl-11">
                          {row.original.team.length === 0 && <p className="py-2 text-sm text-muted-foreground">Nobody on this team yet. Add a host.</p>}
                          {row.original.team.map((u) => (
                            <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-1.5 last:border-0">
                              <div className="flex min-w-0 items-baseline gap-2">
                                <span className="truncate text-sm font-medium">{u.name}</span>
                                <span className="truncate text-xs text-muted-foreground">{u.email}</span>
                                <Badge variant="outline" className="capitalize">
                                  {u.role}
                                </Badge>
                              </div>
                              <Button size="sm" variant="ghost" disabled={pending} onClick={() => actions.inviteLink(row.original, u)}>
                                New invite link
                              </Button>
                            </div>
                          ))}
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                  No organizations match.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
