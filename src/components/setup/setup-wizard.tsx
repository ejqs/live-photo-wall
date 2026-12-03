"use client";

import { CheckIcon, ImagesIcon, MonitorIcon, PaletteIcon, PrinterIcon, QrCodeIcon, SparklesIcon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createWall } from "@/app/account/actions";
import { finishSetup, setupEvent, setupGuests, setupLook, setupRules, type SetupRules } from "@/app/setup/actions";
import { SwitchRow } from "@/components/admin/controls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSeparator, FieldSet, FieldTitle } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { DESIGN_PRESETS, type DesignPreset } from "@/lib/design-presets";
import { cn } from "@/lib/utils";
import { DesignOverlay } from "@/wall/design-overlay";
import { track } from "@/lib/analytics";

type Props = {
  firstName: string;
  appUrl: string;
  publicPage: string | null;
  guestLink: string;
  event: { name: string; endsAt: string | null };
  tagline: string;
  guest: { headline: string; intro: string };
  rules: SetupRules;
  grid: { cols: number; rows: number };
  walls: { id: string; name: string; key: string }[];
};

const STEPS = ["Welcome", "Your event", "The look", "Guest page", "Photo rules", "The big screen", "Next steps"] as const;

const KEEP_DAYS = [7, 30, 90, 365];

/** Stand-in photos for the look previews: soft generic tiles, so the design is what stands out. */
const TILES = ["#94a3b8", "#a8a29e", "#cbd5e1", "#d6d3d1", "#7dd3fc", "#fda4af", "#fcd34d", "#86efac", "#c4b5fd", "#e7e5e4"];

/** A small 16:9 picture of a preset on the wall, with placeholder tiles for photos. */
function LookPreview({ preset, title, tagline, grid, qrUrl }: { preset: DesignPreset; title: string; tagline: string; grid: { cols: number; rows: number }; qrUrl: string }) {
  const d = preset.build(title || "Your event", tagline);
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-md" style={{ background: d.background, containerType: "size" }}>
      <div
        className="absolute inset-0 grid"
        style={{ gap: `${d.gap}cqh`, padding: `${d.gap}cqh`, gridTemplateColumns: `repeat(${grid.cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${grid.rows}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: grid.cols * grid.rows }, (_, i) => (
          <span key={i} style={{ background: TILES[(i * 7) % TILES.length], borderRadius: `${d.radius}cqh`, opacity: 0.85 }} />
        ))}
      </div>
      <DesignOverlay design={d} fonts={[]} assets={{}} qrUrl={qrUrl} grid={grid} />
    </div>
  );
}

/** A radio choice laid out as a card with a title and a plain-language explanation. */
function Choice({ id, value, title, hint }: { id: string; value: string; title: string; hint: string }) {
  return (
    <FieldLabel htmlFor={id}>
      <Field orientation="horizontal">
        <RadioGroupItem value={value} id={id} />
        <FieldContent>
          <FieldTitle>{title}</FieldTitle>
          <FieldDescription>{hint}</FieldDescription>
        </FieldContent>
      </Field>
    </FieldLabel>
  );
}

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
  const [info, setInfo] = useState({ name: props.event.name, tagline: props.tagline, endsAt: toLocal(props.event.endsAt) });
  const [guest, setGuest] = useState(props.guest);
  const [rules, setRules] = useState(props.rules);
  const [look, setLook] = useState(DESIGN_PRESETS[0].id);
  const keepDays = KEEP_DAYS.includes(rules.retentionDays) ? KEEP_DAYS : [...KEEP_DAYS, rules.retentionDays].sort((a, b) => a - b);
  const [wallName, setWallName] = useState("Main screen");
  const [walls, setWalls] = useState(props.walls);
  const host = props.appUrl.replace(/^https?:\/\//, "");

  const next = () => setStep((s) => Math.min(STEPS.length - 1, s + 1));
  const back = () => setStep((s) => Math.max(0, s - 1));
  const finish = (skipped: boolean) =>
    start(async () => {
      const r = await finishSetup(skipped);
      if (!r.ok) return void toast.error(r.error);
      track("setup_finished", { skipped });
      router.replace("/account");
      router.refresh();
    });

  return (
    <div className={cn("flex w-full flex-col gap-5", step === 2 ? "max-w-3xl" : "max-w-xl")}>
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
                const r = await setupEvent({ name: info.name, tagline: info.tagline, endsAt: info.endsAt ? new Date(info.endsAt).toISOString() : null });
                if (!r.ok) return void toast.error(r.error);
                next();
              });
            }}
          >
            <CardHeader>
              <CardTitle className="text-xl">Your event</CardTitle>
              <CardDescription>The name and tagline go on the wall and on the guest page.</CardDescription>
            </CardHeader>
            <CardContent className="mt-4">
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="s-name">Event name</FieldLabel>
                  <Input id="s-name" required maxLength={80} value={info.name} onChange={(e) => setInfo({ ...info, name: e.target.value })} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="s-tag">Tagline (optional)</FieldLabel>
                  <Input id="s-tag" maxLength={120} placeholder="Thanks for celebrating with us" value={info.tagline} onChange={(e) => setInfo({ ...info, tagline: e.target.value })} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="s-end">When does it end? (optional)</FieldLabel>
                  <Input id="s-end" type="datetime-local" value={info.endsAt} onChange={(e) => setInfo({ ...info, endsAt: e.target.value })} />
                  <FieldDescription>After this, your public page shows a thank-you. You&apos;ll choose how long to keep guest photos in a moment.</FieldDescription>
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
                const r = await setupLook(look);
                if (!r.ok) return void toast.error(r.error);
                next();
              });
            }}
          >
            <CardHeader>
              <CardTitle className="text-xl">Pick a look for the wall</CardTitle>
              <CardDescription>
                Start from one of these. You can change colors, fonts and layout, or add your logo, any time on the Design page.
              </CardDescription>
            </CardHeader>
            <CardContent className="mt-4">
              <RadioGroup value={look} onValueChange={setLook} className="grid gap-3 sm:grid-cols-2" aria-label="Wall look">
                {DESIGN_PRESETS.map((p) => (
                  <FieldLabel key={p.id} htmlFor={`look-${p.id}`} className="cursor-pointer">
                    <Field className="gap-2">
                      <LookPreview preset={p} title={info.name} tagline={info.tagline} grid={props.grid} qrUrl={props.guestLink} />
                      <div className="flex items-start gap-2">
                        <RadioGroupItem value={p.id} id={`look-${p.id}`} className="mt-0.5" />
                        <FieldContent>
                          <FieldTitle>{p.name}</FieldTitle>
                          <FieldDescription>{p.desc}</FieldDescription>
                        </FieldContent>
                      </div>
                    </Field>
                  </FieldLabel>
                ))}
              </RadioGroup>
            </CardContent>
            <CardFooter className="mt-6 justify-between gap-2">
              <Button type="button" variant="ghost" onClick={back}>
                Back
              </Button>
              <Button type="submit" disabled={pending}>
                {pending && <Spinner data-icon="inline-start" />}
                Use this look
              </Button>
            </CardFooter>
          </form>
        </Card>
      )}

      {step === 3 && (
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

      {step === 4 && (
        <Card>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await setupRules(rules);
                if (!r.ok) return void toast.error(r.error);
                next();
              });
            }}
          >
            <CardHeader>
              <CardTitle className="text-xl">Photo rules</CardTitle>
              <CardDescription>The settings most hosts care about. We picked safe defaults, so only change what you want to.</CardDescription>
            </CardHeader>
            <CardContent className="mt-4">
              <FieldGroup>
                <FieldSet>
                  <FieldLegend>When a guest shares a photo</FieldLegend>
                  <RadioGroup value={rules.review ? "review" : "auto"} onValueChange={(v) => setRules({ ...rules, review: v === "review" })}>
                    <Choice
                      id="r-review"
                      value="review"
                      title="I'll check it first"
                      hint="New photos wait on the Photos page until you or a helper approves them. Safest if you don't know every guest."
                    />
                    <Choice
                      id="r-auto"
                      value="auto"
                      title="Put it straight on the wall"
                      hint="Auto-approve: photos appear within seconds, no one has to watch. You can still take any photo down."
                    />
                  </RadioGroup>
                </FieldSet>

                <FieldSeparator />

                <FieldSet>
                  <FieldLegend>What guests can do</FieldLegend>
                  <FieldGroup>
                    <SwitchRow
                      label="Take a photo with the camera"
                      hint="Opens the phone camera right from the guest page."
                      checked={rules.camera}
                      disabled={rules.camera && !rules.library}
                      onChange={(v) => setRules({ ...rules, camera: v })}
                    />
                    <SwitchRow
                      label="Pick photos from their gallery"
                      hint="Lets guests share photos they took earlier. At least one of these two stays on."
                      checked={rules.library}
                      disabled={rules.library && !rules.camera}
                      onChange={(v) => setRules({ ...rules, library: v })}
                    />
                    <SwitchRow
                      label="Ask for a caption"
                      hint="Guests must write a short message with each photo. It shows with their name in the guest gallery."
                      checked={rules.captionRequired}
                      onChange={(v) => setRules({ ...rules, captionRequired: v })}
                    />
                    <Field orientation="horizontal">
                      <FieldContent>
                        <FieldLabel htmlFor="r-per">Photos per guest</FieldLabel>
                        <FieldDescription>The most each phone can share, so one guest can&apos;t fill the wall.</FieldDescription>
                      </FieldContent>
                      <Input
                        id="r-per"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={100}
                        required
                        className="w-20"
                        value={rules.perGuest}
                        onChange={(e) => setRules({ ...rules, perGuest: Number(e.target.value) })}
                      />
                    </Field>
                    <SwitchRow
                      label="Show a countdown"
                      hint="When an approved photo is about to appear on the main screen, the guest sees a countdown so they can look up."
                      checked={rules.countdown}
                      onChange={(v) => setRules({ ...rules, countdown: v })}
                    />
                    <SwitchRow
                      label="Let guests browse everyone's photos"
                      hint="Adds a link to a gallery of all approved photos, so people can find and save their favorites."
                      checked={rules.gallery}
                      onChange={(v) => setRules({ ...rules, gallery: v })}
                    />
                  </FieldGroup>
                </FieldSet>

                <FieldSeparator />

                <FieldSet>
                  <FieldLegend>Which photos the wall shows first</FieldLegend>
                  <RadioGroup value={rules.order} onValueChange={(v) => setRules({ ...rules, order: v as SetupRules["order"] })}>
                    <Choice
                      id="r-guests"
                      value="guests-first"
                      title="Newest guest photos first"
                      hint="Fresh photos jump the queue, so guests see theirs quickly. Your own photos fill the gaps."
                    />
                    <Choice
                      id="r-file"
                      value="filename"
                      title="My photos in order, then guests"
                      hint="Plays the photos you upload by file name (2 before 10), then guest photos oldest to newest. Good for a story."
                    />
                    <Choice id="r-random" value="random" title="Shuffle everything" hint="A random mix, so the wall never feels repetitive." />
                  </RadioGroup>
                </FieldSet>

                <FieldSeparator />

                <FieldSet>
                  <FieldLegend>After the event</FieldLegend>
                  <FieldGroup>
                    <Field orientation="horizontal">
                      <FieldContent>
                        <FieldLabel htmlFor="r-keep">Keep guest photos for</FieldLabel>
                        <FieldDescription>Counted from the end of the event. Download what you want before then; after that they&apos;re deleted for good.</FieldDescription>
                      </FieldContent>
                      <Select value={String(rules.retentionDays)} onValueChange={(v) => setRules({ ...rules, retentionDays: Number(v) })}>
                        <SelectTrigger id="r-keep" className="w-32">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {keepDays.map((d) => (
                            <SelectItem key={d} value={String(d)}>
                              {d === 365 ? "1 year" : `${d} days`}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    <SwitchRow
                      label="Public event page"
                      hint="A page about your event that anyone with the link can open. Leave it off until you've set it up on the Landing page screen."
                      checked={rules.publicPage}
                      onChange={(v) => setRules({ ...rules, publicPage: v })}
                    />
                  </FieldGroup>
                </FieldSet>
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

      {step === 5 && (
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

      {step === 6 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">You&apos;re set up</CardTitle>
            <CardDescription>A few more things you might want before the day. They&apos;re also on your overview page.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y rounded-lg border">
              {[
                { icon: ImagesIcon, href: "/account/photos", title: "Add your own photos", hint: "Photos you already have keep the wall busy before guests start sharing." },
                { icon: PaletteIcon, href: "/account/design", title: "Make the wall yours", hint: "Colors, fonts, your logo, and where the QR code sits." },
                { icon: PrinterIcon, href: "/account/qr-cards", title: "Print QR cards for the tables", hint: "So guests can share from their seat." },
                { icon: UsersIcon, href: "/account/team", title: "Invite helpers", hint: "Moderators can approve photos from their phone during the event." },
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
                        track("setup_finished", { skipped: false });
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
