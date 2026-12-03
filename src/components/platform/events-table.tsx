"use client";

import {
  type ColumnDef,
  type ColumnFiltersState,
  type FilterFn,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  type SortingState,
  useReactTable,
} from "@tanstack/react-table";
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon, ExternalLinkIcon, MoreHorizontalIcon, SearchIcon, XIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { EventSummary, OrgSummary } from "./events-manager";

export type EventStatus = "on" | "off" | "new";
const statusOf = (e: EventSummary): EventStatus => (e.disabled ? "off" : e.setUp ? "on" : "new");
const STATUS_LABEL: Record<EventStatus, string> = { on: "On", off: "Off", new: "Not set up yet" };

function ago(t: number) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 2) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** Search matches the event's name and address and its organization's name. */
const search: FilterFn<EventSummary> = (row, _id, value: string) => {
  const q = value.trim().toLowerCase();
  if (!q) return true;
  const e = row.original;
  return [e.name, e.slug, e.organizationName].some((s) => s.toLowerCase().includes(q));
};

export type EventActions = {
  open: (e: EventSummary) => void;
  toggle: (e: EventSummary) => void;
  rename: (e: EventSummary) => void;
  remove: (e: EventSummary) => void;
  showOrg: (orgId: string) => void;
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

/** Every event on the deployment: search by name, address or organization; filter by organization and status; sort any column. */
export function EventsTable({
  events,
  orgs,
  host,
  openId,
  actingAs,
  pending,
  actions,
  columnFilters,
  setColumnFilters,
}: {
  /** lifted so the organizations tab can open this table filtered to one organization */
  columnFilters: ColumnFiltersState;
  setColumnFilters: React.Dispatch<React.SetStateAction<ColumnFiltersState>>;
  events: EventSummary[];
  orgs: OrgSummary[];
  host: string;
  openId: string | null;
  actingAs: boolean;
  pending: boolean;
  actions: EventActions;
}) {
  const [globalFilter, setGlobalFilter] = useState("");
  const [sorting, setSorting] = useState<SortingState>([{ id: "createdAt", desc: true }]);

  const columns = useMemo<ColumnDef<EventSummary>[]>(
    () => [
      {
        id: "name",
        accessorKey: "name",
        header: ({ column }) => <SortHeader label="Event" sorted={column.getIsSorted()} onClick={() => column.toggleSorting(column.getIsSorted() === "asc")} />,
        cell: ({ row: { original: e } }) => (
          <div className="flex min-w-48 flex-col gap-0.5">
            <span className="flex flex-wrap items-center gap-1.5 font-medium">
              {e.name}
              {e.mine && <Badge variant="secondary">Yours</Badge>}
              {e.home && <Badge variant="outline">Home page</Badge>}
              {actingAs && openId === e.id && <Badge>Open now</Badge>}
            </span>
            <a href={`/e/${e.slug}`} target="_blank" rel="noreferrer" className="inline-flex w-fit items-center gap-1 text-xs text-muted-foreground hover:underline">
              {host}/e/{e.slug}
              <ExternalLinkIcon className="size-3" />
            </a>
          </div>
        ),
      },
      {
        id: "organization",
        accessorKey: "organizationId",
        header: ({ column }) => (
          <SortHeader label="Organization" sorted={column.getIsSorted()} onClick={() => column.toggleSorting(column.getIsSorted() === "asc")} />
        ),
        sortingFn: (a, b) => a.original.organizationName.localeCompare(b.original.organizationName),
        filterFn: "equals",
        cell: ({ row: { original: e } }) => (
          <button type="button" className="text-left hover:underline" onClick={() => actions.showOrg(e.organizationId)}>
            {e.organizationName}
          </button>
        ),
      },
      {
        id: "status",
        accessorFn: statusOf,
        header: "Status",
        filterFn: "equals",
        enableSorting: false,
        cell: ({ row: { original: e } }) => {
          const s = statusOf(e);
          return <Badge variant={s === "off" ? "destructive" : s === "new" ? "outline" : "secondary"}>{STATUS_LABEL[s]}</Badge>;
        },
      },
      {
        id: "guestPhotos",
        accessorKey: "guestPhotos",
        header: ({ column }) => (
          <SortHeader numeric label="Guest photos" sorted={column.getIsSorted()} onClick={() => column.toggleSorting(column.getIsSorted() === "asc")} />
        ),
        cell: ({ row: { original: e } }) => <div className="text-right tabular-nums">{e.guestPhotos}</div>,
      },
      {
        id: "walls",
        accessorKey: "walls",
        header: ({ column }) => <SortHeader numeric label="Walls" sorted={column.getIsSorted()} onClick={() => column.toggleSorting(column.getIsSorted() === "asc")} />,
        cell: ({ row: { original: e } }) => <div className="text-right tabular-nums">{e.walls}</div>,
      },
      {
        id: "lastWallSeen",
        accessorFn: (e) => e.lastWallSeen ?? 0,
        header: ({ column }) => (
          <SortHeader label="A wall last online" sorted={column.getIsSorted()} onClick={() => column.toggleSorting(column.getIsSorted() === "asc")} />
        ),
        cell: ({ row: { original: e } }) => <span className="whitespace-nowrap">{e.lastWallSeen ? ago(e.lastWallSeen) : "Never"}</span>,
      },
      {
        id: "createdAt",
        accessorKey: "createdAt",
        header: ({ column }) => <SortHeader label="Created" sorted={column.getIsSorted()} onClick={() => column.toggleSorting(column.getIsSorted() === "asc")} />,
        cell: ({ row: { original: e } }) => (
          <span className="whitespace-nowrap">{new Date(e.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span>
        ),
      },
      {
        id: "actions",
        enableSorting: false,
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row: { original: e } }) => (
          <div className="flex justify-end gap-1">
            <Button size="sm" variant="outline" disabled={pending} onClick={() => actions.open(e)}>
              Open
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon-sm" variant="ghost" aria-label={`More for ${e.name}`}>
                  <MoreHorizontalIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => actions.showOrg(e.organizationId)}>Team and organization</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => actions.rename(e)}>Rename or change address</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => actions.toggle(e)}>{e.disabled ? "Switch on" : "Switch off"}</DropdownMenuItem>
                {!e.mine && (
                  <DropdownMenuItem variant="destructive" onSelect={() => actions.remove(e)}>
                    Delete event…
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ),
      },
    ],
    [actions, actingAs, host, openId, pending],
  );

  const table = useReactTable({
    data: events,
    columns,
    state: { globalFilter, columnFilters, sorting },
    onGlobalFilterChange: setGlobalFilter,
    onColumnFiltersChange: setColumnFilters,
    onSortingChange: setSorting,
    globalFilterFn: search,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 25 } },
    getRowId: (e) => e.id,
  });

  const orgFilter = (table.getColumn("organization")?.getFilterValue() as string | undefined) ?? "all";
  const statusFilter = (table.getColumn("status")?.getFilterValue() as string | undefined) ?? "all";
  const filtered = table.getFilteredRowModel().rows.length;
  const anyFilter = !!globalFilter || orgFilter !== "all" || statusFilter !== "all";
  const { pageIndex } = table.getState().pagination;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <InputGroup className="sm:max-w-xs">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            aria-label="Search events"
            placeholder="Search events or organizations"
            value={globalFilter}
            onChange={(e) => {
              setGlobalFilter(e.target.value);
              table.setPageIndex(0);
            }}
          />
          {globalFilter && (
            <InputGroupAddon align="inline-end">
              <InputGroupButton size="icon-xs" aria-label="Clear search" onClick={() => setGlobalFilter("")}>
                <XIcon />
              </InputGroupButton>
            </InputGroupAddon>
          )}
        </InputGroup>
        <Select value={orgFilter} onValueChange={(v) => table.getColumn("organization")?.setFilterValue(v === "all" ? undefined : v)}>
          <SelectTrigger className="w-full sm:w-56" aria-label="Filter by organization">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All organizations</SelectItem>
            <SelectSeparator />
            {orgs.map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {o.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={(v) => table.getColumn("status")?.setFilterValue(v === "all" ? undefined : v)}>
          <SelectTrigger className="w-full sm:w-44" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any status</SelectItem>
            <SelectSeparator />
            {(Object.keys(STATUS_LABEL) as EventStatus[]).map((s) => (
              <SelectItem key={s} value={s}>
                {STATUS_LABEL[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {anyFilter && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setGlobalFilter("");
              setColumnFilters([]);
            }}
          >
            Clear filters
          </Button>
        )}
        <span className="text-sm text-muted-foreground sm:ml-auto" aria-live="polite">
          {anyFilter ? `${filtered} of ${events.length}` : events.length} {events.length === 1 ? "event" : "events"}
        </span>
      </div>

      <div className="rounded-md border bg-background">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id}>
                {hg.headers.map((h) => (
                  <TableHead key={h.id} className={h.column.id === "guestPhotos" || h.column.id === "walls" ? "text-right" : undefined}>
                    {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} className={row.original.disabled ? "opacity-70" : undefined}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                  {events.length ? "No events match." : "No events yet. Create one and send its host the invite link."}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {table.getPageCount() > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <span className="text-muted-foreground">
            Page {pageIndex + 1} of {table.getPageCount()}
          </span>
          <Button variant="outline" size="sm" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}>
            Previous
          </Button>
          <Button variant="outline" size="sm" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}>
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
