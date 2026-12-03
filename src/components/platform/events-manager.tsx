"use client";

import { MoreHorizontalIcon, PlusIcon, SearchIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { addHost, deleteEvent, hostInviteLink, openEvent, provisionEvent, renameEvent, renameOrganization, setEventEnabled, type HostAdded } from "@/app/admin/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { authClient } from "@/lib/auth-client";
import type { Role } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { EventsTable, type EventActions } from "./events-table";
import { InviteDialog, type ShownInvite } from "./invite-dialog";

export type EventSummary = {
  id: string;
  name: string;
  slug: string;
  organizationId: string;
  organizationName: string;
  createdAt: number;
  disabled: boolean;
  home: boolean;
  /** EJ is on this event's organization */
  mine: boolean;
  setUp: boolean;
  guestPhotos: number;
  rosterPhotos: number;
  walls: number;
  lastWallSeen: number | null;
};

export type OrgSummary = {
  id: string;
  name: string;
  createdAt: number;
  mine: boolean;
  events: number;
  team: { id: string; name: string; email: string; role: Role }[];
};

const NEW_ORG = "__new";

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

const emptyForm = { name: "", slug: "", organizationId: NEW_ORG, organizationName: "", hostName: "", hostEmail: "" };

export function EventsManager({
  events,
  orgs,
  me,
  appUrl,
}: {
  events: EventSummary[];
  orgs: OrgSummary[];
  me: { name: string; open: string | null; actingAs: boolean };
  appUrl: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [tab, setTab] = useState("events");
  const [focusOrg, setFocusOrg] = useState<string | null>(null);
  const [orgQuery, setOrgQuery] = useState("");
  const [invite, setInvite] = useState<ShownInvite | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [slugTouched, setSlugTouched] = useState(false);
  const [hostFor, setHostFor] = useState<OrgSummary | null>(null);
  const [hostForm, setHostForm] = useState({ name: "", email: "" });
  const [editing, setEditing] = useState<EventSummary | null>(null);
  const [editForm, setEditForm] = useState({ name: "", slug: "" });
  const [renamingOrg, setRenamingOrg] = useState<OrgSummary | null>(null);
  const [orgName, setOrgName] = useState("");
  const [deleting, setDeleting] = useState<EventSummary | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const host = appUrl.replace(/^https?:\/\//, "");

  /** Show what happened to a host: an invite link to send, or a note that they already have an account. */
  const hostAdded = (h: HostAdded | null | undefined, who: string, what: string) => {
    if (h?.invite) setInvite({ ...h.invite, who, event: what });
    else if (h?.existing) toast.success(`${who} already has an account. They keep their password and see ${what} next time they sign in.`, { duration: 10000 });
  };

  const actions = useMemo<EventActions>(
    () => ({
      open: (e) =>
        start(async () => {
          const r = await openEvent(e.id);
          if (!r.ok) return void toast.error(r.error);
          router.push("/account");
          router.refresh();
        }),
      toggle: (e) =>
        start(async () => {
          const r = await setEventEnabled(e.id, e.disabled);
          if (!r.ok) toast.error(r.error);
          else toast.success(e.disabled ? `${e.name} is on again` : `${e.name} is off. Its walls and guest link stop working.`);
        }),
      rename: (e) => {
        setEditForm({ name: e.name, slug: e.slug });
        setEditing(e);
      },
      remove: (e) => {
        setConfirmText("");
        setDeleting(e);
      },
      showOrg: (id) => {
        setOrgQuery("");
        setFocusOrg(id);
        setTab("orgs");
      },
    }),
    [router],
  );

  useEffect(() => {
    if (tab !== "orgs" || !focusOrg) return;
    document.getElementById(`org-${focusOrg}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [tab, focusOrg]);

  const newEventIn = (orgId: string) => {
    setForm({ ...emptyForm, organizationId: orgId });
    setSlugTouched(false);
    setCreating(true);
  };

  const shownOrgs = orgs.filter((o) => {
    const q = orgQuery.trim().toLowerCase();
    return !q || o.name.toLowerCase().includes(q) || o.team.some((t) => t.name.toLowerCase().includes(q) || t.email.toLowerCase().includes(q));
  });
  const newOrg = form.organizationId === NEW_ORG;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground">Live Photo Wall · admin</p>
          <h1 className="text-2xl font-bold tracking-tight">Events</h1>
          <p className="text-sm text-muted-foreground">
            Each event has its own photos, walls, guest link and settings. Its organization&apos;s team works on it; one person can be on several teams.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" asChild>
            <Link href="/account">Back to my events</Link>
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
          <Button onClick={() => newEventIn(NEW_ORG)}>
            <PlusIcon data-icon="inline-start" />
            New event
          </Button>
        </div>
      </header>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="events">Events · {events.length}</TabsTrigger>
          <TabsTrigger value="orgs">Organizations · {orgs.length}</TabsTrigger>
        </TabsList>

        <TabsContent value="events" className="mt-3">
          <EventsTable events={events} orgs={orgs} host={host} openId={me.open} actingAs={me.actingAs} pending={pending} actions={actions} />
        </TabsContent>

        <TabsContent value="orgs" className="mt-3 flex flex-col gap-3">
          <InputGroup className="sm:max-w-xs">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput aria-label="Search organizations" placeholder="Search organizations or people" value={orgQuery} onChange={(e) => setOrgQuery(e.target.value)} />
          </InputGroup>
          {shownOrgs.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No organizations match.</p>}
          {shownOrgs.map((o) => (
            <Card key={o.id} id={`org-${o.id}`} className={cn("scroll-mt-4", focusOrg === o.id && "ring-2 ring-primary")}>
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">
                  {o.name}
                  {o.mine && <Badge variant="secondary">Yours</Badge>}
                </CardTitle>
                <CardDescription>
                  {o.events === 1 ? "1 event" : `${o.events} events`}
                  {" · "}
                  {o.team.length === 1 ? "1 person" : `${o.team.length} people`}
                  {" · "}created {new Date(o.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                </CardDescription>
                <CardAction className="flex gap-1">
                  <Button size="sm" variant="outline" onClick={() => newEventIn(o.id)}>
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
                      <DropdownMenuItem
                        onSelect={() => {
                          setHostForm({ name: "", email: "" });
                          setHostFor(o);
                        }}
                      >
                        Add a host
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => {
                          setOrgName(o.name);
                          setRenamingOrg(o);
                        }}
                      >
                        Rename
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </CardAction>
              </CardHeader>
              <CardContent>
                <div className="flex flex-col divide-y rounded-md border">
                  {o.team.length === 0 && <p className="p-3 text-sm text-muted-foreground">Nobody on this team yet. Add a host.</p>}
                  {o.team.map((u) => (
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
                            const r = await hostInviteLink(u.id, o.id);
                            if (!r.ok || !r.data) return void toast.error(r.ok ? "Try again." : r.error);
                            setInvite({ ...r.data, who: u.name, event: o.name });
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
        </TabsContent>
      </Tabs>

      {/* new event */}
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New event</DialogTitle>
            <DialogDescription>
              {newOrg
                ? "Creates an empty photo wall in a new organization, with the host as its owner. A new host gets an invite link to send them; someone who already has an account just sees it next time they sign in."
                : "Creates an empty photo wall in this organization. Its whole team sees it right away."}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await provisionEvent({ ...form, organizationId: newOrg ? null : form.organizationId });
                if (!r.ok || !r.data) return void toast.error(r.ok ? "Try again." : r.error);
                setCreating(false);
                if (newOrg) hostAdded(r.data.host, form.hostName, form.name);
                else toast.success(`Created ${form.name}`);
                setForm(emptyForm);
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
                <FieldLegend>Organization</FieldLegend>
                <Field>
                  <FieldLabel htmlFor="p-org">Belongs to</FieldLabel>
                  <Select value={form.organizationId} onValueChange={(v) => setForm({ ...form, organizationId: v })}>
                    <SelectTrigger id="p-org" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NEW_ORG}>A new organization</SelectItem>
                      {orgs.length > 0 && <SelectSeparator />}
                      {orgs.map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {o.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldDescription>Everyone on an organization&apos;s team works on all of its events.</FieldDescription>
                </Field>
                {newOrg && (
                  <Field>
                    <FieldLabel htmlFor="p-org-name">Organization name</FieldLabel>
                    <Input
                      id="p-org-name"
                      maxLength={80}
                      placeholder={form.name || "The Rivera family"}
                      value={form.organizationName}
                      onChange={(e) => setForm({ ...form, organizationName: e.target.value })}
                    />
                    <FieldDescription>A family, a planner or a venue. Leave empty to use the event&apos;s name.</FieldDescription>
                  </Field>
                )}
              </FieldSet>
              {newOrg && (
                <FieldSet>
                  <FieldLegend>The host</FieldLegend>
                  <Field>
                    <FieldLabel htmlFor="p-host">Name</FieldLabel>
                    <Input id="p-host" required maxLength={60} autoComplete="off" value={form.hostName} onChange={(e) => setForm({ ...form, hostName: e.target.value })} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="p-email">Email</FieldLabel>
                    <Input
                      id="p-email"
                      type="email"
                      required
                      maxLength={200}
                      autoComplete="off"
                      value={form.hostEmail}
                      onChange={(e) => setForm({ ...form, hostEmail: e.target.value })}
                    />
                    <FieldDescription>They sign in with this. It&apos;s fine if they already host another event. Nothing is emailed: you send the link yourself.</FieldDescription>
                  </Field>
                </FieldSet>
              )}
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
            <DialogDescription>Hosts are owners: they can do everything for this organization&apos;s events, including its team.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const o = hostFor!;
              start(async () => {
                const r = await addHost(o.id, hostForm);
                if (!r.ok || !r.data) return void toast.error(r.ok ? "Try again." : r.error);
                setHostFor(null);
                hostAdded(r.data, hostForm.name, o.name);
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

      {/* rename organization */}
      <Dialog open={!!renamingOrg} onOpenChange={(o) => !o && setRenamingOrg(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename {renamingOrg?.name}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const o = renamingOrg!;
              start(async () => {
                const r = await renameOrganization(o.id, orgName);
                if (!r.ok) return void toast.error(r.error);
                setRenamingOrg(null);
              });
            }}
          >
            <Field>
              <FieldLabel htmlFor="o-name">Name</FieldLabel>
              <Input id="o-name" required maxLength={80} value={orgName} onChange={(e) => setOrgName(e.target.value)} />
            </Field>
            <DialogFooter className="mt-6">
              <Button type="submit" disabled={pending}>
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* rename event */}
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
              This deletes every photo, wall, setting and export of this event. Its organization and team stay. It can&apos;t be undone. To keep everything but
              stop it, switch it off instead.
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
