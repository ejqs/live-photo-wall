"use client";

import { CheckIcon, ImagesIcon, MonitorIcon, PaletteIcon, PrinterIcon, QrCodeIcon, SparklesIcon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createWall } from "@/app/admin/actions";
import { finishSetup, setupGuests, setupParty } from "@/app/setup/actions";
import { SwitchRow } from "@/components/admin/controls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type Props = {
  firstName: string;
  appUrl: string;
  publicPage: string | null;
  guestLink: string;
  event: { name: string; endsAt: string | null };
  tagline: string;
  guest: { headline: string; intro: string; review: boolean; captionRequired: boolean };
  walls: { id: string; name: string; key: string }[];
};

const STEPS = ["Welcome", "Your party", "Guests", "The big screen", "Next steps"] as const;

/** ISO -> value for <input type="datetime-local"> in the browser's time zone */
function toLocal(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function SetupWizard(props: Props) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [pending, start] = useTransition();
  const [party, setParty] = useState({ name: props.event.name, tagline: props.tagline, endsAt: toLocal(props.event.endsAt) });
  const [guest, setGuest] = useState(props.guest);
  const [wallName, setWallName] = useState("Main screen");
  const [walls, setWalls] = useState(props.walls);
  const host = props.appUrl.replace(/^https?:\/\//, "");

  const next = () => setStep((s) => Math.min(STEPS.length - 1, s + 1));
  const back = () => setStep((s) => Math.max(0, s - 1));
  const finish = (skipped: boolean) =>
    start(async () => {
      const r = await finishSetup(skipped);
      if (!r.ok) return void toast.error(r.error);
      router.replace("/admin");
      router.refresh();
    });

  return (
    <div className="flex w-full max-w-xl flex-col gap-5">
      <ol aria-label="Setup steps" className="flex items-center gap-1.5">
        {STEPS.map((label, i) => (
          <li key={label} className="flex flex-1 flex-col gap-1.5">
            <span className={cn("h-1.5 rounded-full bg-border transition-colors", i <= step && "bg-primary")} />
            <span className={cn("hidden text-xs text-muted-foreground sm:block", i === step && "font-medium text-foreground")} aria-current={i === step ? "step" : undefined}>
              {label}
            </span>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">Welcome, {props.firstName}!</CardTitle>
            <CardDescription>
              Let&apos;s get your photo wall ready. It takes about three minutes, and you can change everything later.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-3 text-sm">
              <li className="flex gap-3">
                <SparklesIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span>
                  <strong>Guests scan a QR code</strong> on the big screen and add their photos from their phone. No app to install.
                </span>
              </li>
              <li className="flex gap-3">
                <CheckIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span>
                  <strong>You approve them</strong> (or let them go straight up), and they appear on the wall within seconds.
                </span>
              </li>
              <li className="flex gap-3">
                <ImagesIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span>
                  <strong>Afterwards</strong> you can download every photo, or a video of the wall.
                </span>
              </li>
            </ul>
          </CardContent>
          <CardFooter className="justify-between gap-2">
            <Button variant="ghost" disabled={pending} onClick={() => finish(true)}>
              Skip setup
            </Button>
            <Button onClick={next}>Let&apos;s go</Button>
          </CardFooter>
        </Card>
      )}

      {step === 1 && (
        <Card>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await setupParty({ name: party.name, tagline: party.tagline, endsAt: party.endsAt ? new Date(party.endsAt).toISOString() : null });
                if (!r.ok) return void toast.error(r.error);
                next();
              });
            }}
          >
            <CardHeader>
              <CardTitle className="text-xl">Your party</CardTitle>
              <CardDescription>The name and tagline go on the wall and on the guest page.</CardDescription>
            </CardHeader>
            <CardContent className="mt-4">
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="s-name">Party name</FieldLabel>
                  <Input id="s-name" required maxLength={80} value={party.name} onChange={(e) => setParty({ ...party, name: e.target.value })} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="s-tag">Tagline (optional)</FieldLabel>
                  <Input id="s-tag" maxLength={120} placeholder="Thanks for celebrating with us" value={party.tagline} onChange={(e) => setParty({ ...party, tagline: e.target.value })} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="s-end">When does it end? (optional)</FieldLabel>
                  <Input id="s-end" type="datetime-local" value={party.endsAt} onChange={(e) => setParty({ ...party, endsAt: e.target.value })} />
                  <FieldDescription>After this, your public page shows a thank-you, and guest photos are deleted 30 days later. You can change both in Event settings.</FieldDescription>
                </Field>
              </FieldGroup>
            </CardContent>
            <CardFooter className="mt-6 justify-between gap-2">
              <Button type="button" variant="ghost" onClick={back}>
                Back
              </Button>
              <Button type="submit" disabled={pending}>
                {pending && <Spinner data-icon="inline-start" />}
                Continue
              </Button>
            </CardFooter>
          </form>
        </Card>
      )}

      {step === 2 && (
        <Card>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await setupGuests(guest);
                if (!r.ok) return void toast.error(r.error);
                next();
              });
            }}
          >
            <CardHeader>
              <CardTitle className="text-xl">What guests see</CardTitle>
              <CardDescription>This is the page that opens when someone scans the QR code.</CardDescription>
            </CardHeader>
            <CardContent className="mt-4">
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="s-head">Headline</FieldLabel>
                  <Input id="s-head" required maxLength={80} value={guest.headline} onChange={(e) => setGuest({ ...guest, headline: e.target.value })} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="s-intro">A line under it</FieldLabel>
                  <Textarea id="s-intro" maxLength={400} rows={3} value={guest.intro} onChange={(e) => setGuest({ ...guest, intro: e.target.value })} />
                </Field>
                <SwitchRow
                  label="Review photos before they go up"
                  hint={guest.review ? "New photos wait for you (or a helper) on the Photos page." : "Photos go straight on the wall. You can still take any of them down."}
                  checked={guest.review}
                  onChange={(v) => setGuest({ ...guest, review: v })}
                />
                <SwitchRow label="Ask for a caption" checked={guest.captionRequired} onChange={(v) => setGuest({ ...guest, captionRequired: v })} />
              </FieldGroup>
            </CardContent>
            <CardFooter className="mt-6 justify-between gap-2">
              <Button type="button" variant="ghost" onClick={back}>
                Back
              </Button>
              <div className="flex gap-2">
                <Button type="button" variant="outline" asChild>
                  <a href={props.guestLink} target="_blank" rel="noreferrer">
                    Preview
                  </a>
                </Button>
                <Button type="submit" disabled={pending}>
                  {pending && <Spinner data-icon="inline-start" />}
                  Continue
                </Button>
              </div>
            </CardFooter>
          </form>
        </Card>
      )}

      {step === 3 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">The big screen</CardTitle>
            <CardDescription>
              Any TV, projector or LED wall with a web browser works. Each screen pairs once with a short key.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {walls.length === 0 ? (
              <form
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  start(async () => {
                    const r = await createWall(wallName);
                    if (!r.ok || !r.data) return void toast.error(r.ok ? "Try again." : r.error);
                    setWalls([{ id: r.data, name: wallName, key: r.data }]);
                  });
                }}
              >
                <Field>
                  <FieldLabel htmlFor="s-wall">Name this screen</FieldLabel>
                  <div className="flex gap-2">
                    <Input id="s-wall" required maxLength={60} value={wallName} onChange={(e) => setWallName(e.target.value)} />
                    <Button type="submit" disabled={pending}>
                      {pending && <Spinner data-icon="inline-start" />}
                      Add screen
                    </Button>
                  </div>
                  <FieldDescription>Got more than one? Add the others later on the Walls page.</FieldDescription>
                </Field>
              </form>
            ) : (
              walls.map((w) => (
                <div key={w.id} className="flex flex-col gap-3 rounded-lg border bg-muted/50 p-4">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <MonitorIcon className="size-4" />
                    {w.name}
                  </div>
                  <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm">
                    <li>
                      On that screen, open <span className="font-mono font-medium">{host}/wall</span>
                    </li>
                    <li>
                      Type this key: <span className="rounded bg-background px-2 py-0.5 font-mono text-lg font-semibold tracking-widest">{w.key}</span>
                    </li>
                  </ol>
                  <p className="text-xs text-muted-foreground">You can do this now or on the day. The key is also on the Walls page.</p>
                </div>
              ))
            )}
          </CardContent>
          <CardFooter className="justify-between gap-2">
            <Button variant="ghost" onClick={back}>
              Back
            </Button>
            <Button onClick={next} variant={walls.length ? "default" : "outline"}>
              {walls.length ? "Continue" : "Do this later"}
            </Button>
          </CardFooter>
        </Card>
      )}

      {step === 4 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">You&apos;re set up</CardTitle>
            <CardDescription>A few more things you might want before the day. They&apos;re also on your overview page.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y rounded-lg border">
              {[
                { icon: ImagesIcon, href: "/admin/photos", title: "Add your own photos", hint: "Photos you already have keep the wall busy before guests start sharing." },
                { icon: PaletteIcon, href: "/admin/design", title: "Make the wall yours", hint: "Colors, fonts, your logo, and where the QR code sits." },
                { icon: PrinterIcon, href: "/admin/qr-cards", title: "Print QR cards for the tables", hint: "So guests can share from their seat." },
                { icon: UsersIcon, href: "/admin/team", title: "Invite helpers", hint: "Moderators can approve photos from their phone during the party." },
                { icon: QrCodeIcon, href: props.guestLink, title: "Try the guest page yourself", hint: "Upload a test photo and watch it arrive.", external: true },
              ].map((i) => (
                <li key={i.title}>
                  <Link
                    href={i.href}
                    target={i.external ? "_blank" : undefined}
                    className="flex gap-3 p-3 hover:bg-accent"
                    onClick={(e) => {
                      if (i.external) return;
                      // finish first, or the admin would send us straight back here
                      e.preventDefault();
                      start(async () => {
                        await finishSetup(false);
                        router.push(i.href);
                      });
                    }}
                  >
                    <i.icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <span className="flex flex-col">
                      <span className="text-sm font-medium">{i.title}</span>
                      <span className="text-xs text-muted-foreground">{i.hint}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
          <CardFooter className="justify-between gap-2">
            <Button variant="ghost" onClick={back}>
              Back
            </Button>
            <Button disabled={pending} onClick={() => finish(false)}>
              {pending && <Spinner data-icon="inline-start" />}
              Go to my dashboard
            </Button>
          </CardFooter>
        </Card>
      )}
      {props.publicPage && step > 0 && (
        <p className="text-center text-xs text-muted-foreground">
          Your public page will be at <span className="font-mono">{props.publicPage.replace(/^https?:\/\//, "")}</span> once you publish it.
        </p>
      )}
    </div>
  );
}
