"use client";

import { ExternalLinkIcon, MoreHorizontalIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { addHost, provisionEvent, deleteEvent, hostInviteLink, openEvent, renameEvent, setEventEnabled } from "@/app/platform/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldSet, FieldLegend } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth-client";
import type { Role } from "@/lib/auth";
import { InviteDialog, type ShownInvite } from "./invite-dialog";

export type EventSummary = {
  id: string;
  name: string;
  slug: string;
  createdAt: number;
  disabled: boolean;
  home: boolean;
  mine: boolean;
  setUp: boolean;
  guestPhotos: number;
  rosterPhotos: number;
  walls: number;
  lastWallSeen: number | null;
  team: { id: string; name: string; email: string; role: Role }[];
};

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");

function ago(t: number) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 2) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function EventsManager({ events, me, appUrl }: { events: EventSummary[]; me: { name: string; actingAs: string | null }; appUrl: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [invite, setInvite] = useState<ShownInvite | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: "", slug: "", hostName: "", hostEmail: "" });
  const [slugTouched, setSlugTouched] = useState(false);
  const [hostFor, setHostFor] = useState<EventSummary | null>(null);
  const [hostForm, setHostForm] = useState({ name: "", email: "" });
  const [editing, setEditing] = useState<EventSummary | null>(null);
  const [editForm, setEditForm] = useState({ name: "", slug: "" });
  const [deleting, setDeleting] = useState<EventSummary | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const host = appUrl.replace(/^https?:\/\//, "");

  const open = (p: EventSummary) =>
    start(async () => {
      const r = await openEvent(p.mine ? null : p.id);
      if (!r.ok) return void toast.error(r.error);
      router.push("/admin");
      router.refresh();
    });

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground">Live Photo Wall · platform admin</p>
          <h1 className="text-2xl font-bold tracking-tight">Events</h1>
          <p className="text-sm text-muted-foreground">
            Each event gets its own photos, walls, guest link, settings and team. Hosts only ever see their own event.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" asChild>
            <Link href="/admin">Back to admin</Link>
          </Button>
          <Button
            variant="ghost"
            onClick={async () => {
              await authClient.signOut();
              router.replace("/sign-in");
            }}
          >
            Sign out
          </Button>
          <Button onClick={() => setCreating(true)}>
            <PlusIcon data-icon="inline-start" />
            New event
          </Button>
        </div>
      </header>

      {events.length === 0 && (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>No events yet</EmptyTitle>
            <EmptyDescription>Create one and send its host the invite link.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      {events.map((p) => (
        <Card key={p.id} className={p.disabled ? "opacity-70" : undefined}>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2">
              {p.name}
              {p.mine && <Badge variant="secondary">Your event</Badge>}
              {p.home && <Badge variant="outline">Home page</Badge>}
              {me.actingAs === p.id && <Badge>Open in admin</Badge>}
              {p.disabled ? <Badge variant="destructive">Off</Badge> : !p.setUp && <Badge variant="outline">Not set up yet</Badge>}
            </CardTitle>
            <CardDescription>
              <a href={`/e/${p.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">
                {host}/e/{p.slug}
                <ExternalLinkIcon className="size-3" />
              </a>
              {" · "}created {new Date(p.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
            </CardDescription>
            <CardAction className="flex gap-1">
              <Button size="sm" variant="outline" disabled={pending} onClick={() => open(p)}>
                Open admin
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="icon-sm" variant="ghost" aria-label={`More for ${p.name}`}>
                    <MoreHorizontalIcon />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onSelect={() => {
                      setHostForm({ name: "", email: "" });
                      setHostFor(p);
                    }}
                  >
                    Add a host
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      setEditForm({ name: p.name, slug: p.slug });
                      setEditing(p);
                    }}
                  >
                    Rename or change address
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() =>
                      start(async () => {
                        const r = await setEventEnabled(p.id, p.disabled);
                        if (!r.ok) toast.error(r.error);
                        else toast.success(p.disabled ? `${p.name} is on again` : `${p.name} is off. Its walls and guest link stop working.`);
                      })
                    }
                  >
                    {p.disabled ? "Switch on" : "Switch off"}
                  </DropdownMenuItem>
                  {!p.mine && (
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() => {
                        setConfirmText("");
                        setDeleting(p);
                      }}
                    >
                      Delete event…
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-muted-foreground">Guest photos</dt>
                <dd className="font-medium tabular-nums">{p.guestPhotos}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Roster photos</dt>
                <dd className="font-medium tabular-nums">{p.rosterPhotos}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Walls</dt>
                <dd className="font-medium tabular-nums">{p.walls}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">A wall last online</dt>
                <dd className="font-medium">{p.lastWallSeen ? ago(p.lastWallSeen) : "Never"}</dd>
              </div>
            </dl>
            <div className="flex flex-col divide-y rounded-md border">
              {p.team.length === 0 && <p className="p-3 text-sm text-muted-foreground">Nobody on this event yet. Add a host.</p>}
              {p.team.map((u) => (
                <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-medium">{u.name}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {u.email} · <span className="capitalize">{u.role}</span>
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        const r = await hostInviteLink(u.id);
                        if (!r.ok || !r.data) return void toast.error(r.ok ? "Try again." : r.error);
                        setInvite({ ...r.data, who: u.name, event: p.name });
                      })
                    }
                  >
                    New invite link
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ))}

      {/* new event */}
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New event</DialogTitle>
            <DialogDescription>
              Creates an empty photo wall and an account for its host. You get an invite link to send them; they choose a password and a short setup walks them through the rest.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await provisionEvent(form);
                if (!r.ok || !r.data) return void toast.error(r.ok ? "Try again." : r.error);
                setCreating(false);
                setInvite({ ...r.data.invite, who: form.hostName, event: form.name });
                setForm({ name: "", slug: "", hostName: "", hostEmail: "" });
                setSlugTouched(false);
              });
            }}
          >
            <FieldGroup>
              <FieldSet>
                <FieldLegend>The event</FieldLegend>
                <Field>
                  <FieldLabel htmlFor="p-name">Name</FieldLabel>
                  <Input
                    id="p-name"
                    required
                    maxLength={80}
                    placeholder="Sam & Alex's Wedding"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value, slug: slugTouched ? form.slug : slugify(e.target.value) })}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="p-slug">Public page address</FieldLabel>
                  <Input
                    id="p-slug"
                    maxLength={40}
                    className="font-mono"
                    placeholder="sam-and-alex"
                    value={form.slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") });
                    }}
                  />
                  <FieldDescription>
                    {host}/e/{form.slug || "…"}. Leave empty to make one from the name.
                  </FieldDescription>
                </Field>
              </FieldSet>
              <FieldSet>
                <FieldLegend>The host</FieldLegend>
                <Field>
                  <FieldLabel htmlFor="p-host">Name</FieldLabel>
                  <Input id="p-host" required maxLength={60} autoComplete="off" value={form.hostName} onChange={(e) => setForm({ ...form, hostName: e.target.value })} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="p-email">Email</FieldLabel>
                  <Input id="p-email" type="email" required maxLength={200} autoComplete="off" value={form.hostEmail} onChange={(e) => setForm({ ...form, hostEmail: e.target.value })} />
                  <FieldDescription>They sign in with this. Nothing is emailed: you send the link yourself.</FieldDescription>
                </Field>
              </FieldSet>
            </FieldGroup>
            <DialogFooter className="mt-6">
              <Button type="submit" disabled={pending}>
                {pending && <Spinner data-icon="inline-start" />}
                Create event
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* add host */}
      <Dialog open={!!hostFor} onOpenChange={(o) => !o && setHostFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a host to {hostFor?.name}</DialogTitle>
            <DialogDescription>Hosts are owners: they can do everything for this event, including its team.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const p = hostFor!;
              start(async () => {
                const r = await addHost(p.id, hostForm);
                if (!r.ok || !r.data) return void toast.error(r.ok ? "Try again." : r.error);
                setHostFor(null);
                setInvite({ ...r.data, who: hostForm.name, event: p.name });
              });
            }}
          >
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="h-name">Name</FieldLabel>
                <Input id="h-name" required maxLength={60} value={hostForm.name} onChange={(e) => setHostForm({ ...hostForm, name: e.target.value })} />
              </Field>
              <Field>
                <FieldLabel htmlFor="h-email">Email</FieldLabel>
                <Input id="h-email" type="email" required maxLength={200} value={hostForm.email} onChange={(e) => setHostForm({ ...hostForm, email: e.target.value })} />
              </Field>
            </FieldGroup>
            <DialogFooter className="mt-6">
              <Button type="submit" disabled={pending}>
                Add host
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* rename */}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename {editing?.name}</DialogTitle>
            <DialogDescription>Changing the address breaks links to the old public page. Guest links and QR codes keep working.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const p = editing!;
              start(async () => {
                const r = await renameEvent(p.id, editForm);
                if (!r.ok) return void toast.error(r.error);
                setEditing(null);
              });
            }}
          >
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="e-name">Name</FieldLabel>
                <Input id="e-name" required maxLength={80} value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
              </Field>
              <Field>
                <FieldLabel htmlFor="e-slug">Public page address</FieldLabel>
                <Input
                  id="e-slug"
                  required
                  maxLength={40}
                  className="font-mono"
                  value={editForm.slug}
                  onChange={(e) => setEditForm({ ...editForm, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })}
                />
                <FieldDescription>
                  {host}/e/{editForm.slug || "…"}
                </FieldDescription>
              </Field>
            </FieldGroup>
            <DialogFooter className="mt-6">
              <Button type="submit" disabled={pending}>
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* delete */}
      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {deleting?.name}?</DialogTitle>
            <DialogDescription>
              This deletes every photo, wall, setting and export of this event, and its team&apos;s accounts. It can&apos;t be undone. To keep everything but stop
              it, switch it off instead.
            </DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="d-confirm">
              Type <span className="font-mono">{deleting?.slug}</span> to confirm
            </FieldLabel>
            <Input id="d-confirm" autoComplete="off" className="font-mono" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={pending || confirmText.trim() !== deleting?.slug}
              onClick={() => {
                const p = deleting!;
                start(async () => {
                  const r = await deleteEvent(p.id, confirmText);
                  if (!r.ok) return void toast.error(r.error);
                  setDeleting(null);
                  toast.success(`Deleted ${p.name}`);
                });
              }}
            >
              Delete forever
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <InviteDialog invite={invite} onClose={() => setInvite(null)} />
      <p className="pb-6 text-xs text-muted-foreground">Signed in as {me.name}.</p>
    </div>
  );
}
