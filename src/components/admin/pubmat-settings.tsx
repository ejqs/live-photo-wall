"use client";

import { MonitorIcon, MonitorOffIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { savePubmat, showPubmatOnWalls } from "@/app/account/actions";
import { AssetUpload, IMAGE_ACCEPT } from "@/components/admin/asset-upload";
import { ColorRow } from "@/components/admin/controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { AssetItem } from "@/lib/admin-data";
import type { PubmatSettings } from "@/lib/settings-types";

const NONE = "none";

/**
 * The event's pubmat (poster): upload it, choose how it fits odd wall shapes, and switch every wall
 * to it and back. The stats screen has the same switch for whoever runs the screens on the night.
 */
export function PubmatSettingsCard({ initial, images: initialImages, live: initialLive }: { initial: PubmatSettings; images: AssetItem[]; live: boolean }) {
  const [s, setS] = useState(initial);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const [images, setImages] = useState(initialImages);
  const [live, setLive] = useState(initialLive);
  const [prevLive, setPrevLive] = useState(initialLive);
  if (prevLive !== initialLive) {
    // someone pressed the switch on the stats screen
    setPrevLive(initialLive);
    setLive(initialLive);
  }
  const [pending, start] = useTransition();
  const set = <K extends keyof PubmatSettings>(k: K, v: PubmatSettings[K]) => setS((x) => ({ ...x, [k]: v }));
  const dirty = saved !== JSON.stringify(s);
  const byId = (id: string | null) => images.find((a) => a.id === id) ?? null;
  const main = byId(s.assetId);
  const tall = byId(s.tallAssetId);
  const savedHasImage = (() => {
    const v = JSON.parse(saved) as PubmatSettings;
    return !!(byId(v.assetId) || byId(v.tallAssetId));
  })();

  const save = () =>
    start(async () => {
      const r = await savePubmat(s);
      if (!r.ok) return void toast.error(r.error);
      setSaved(JSON.stringify(s));
      if (!s.assetId && !s.tallAssetId) setLive(false);
      toast.success(live ? "Saved. The walls update in a moment." : "Saved.");
    });
  const toggle = (show: boolean) =>
    start(async () => {
      const r = await showPubmatOnWalls(show);
      if (!r.ok) return void toast.error(r.error);
      setLive(show);
      toast.success(show ? "Every wall is fading to the pubmat." : "Every wall is going back to the photos.");
    });

  const picker = (value: string | null, onChange: (v: string | null) => void, empty: string) => (
    <Select value={value ?? NONE} onValueChange={(v) => onChange(v === NONE ? null : v)}>
      <SelectTrigger className="w-full">
        <SelectValue placeholder="Pick an uploaded image" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>{empty}</SelectItem>
        {images.map((a) => (
          <SelectItem key={a.id} value={a.id}>
            {a.name}
            {a.width && a.height ? ` · ${a.width} × ${a.height}` : ""}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Pubmat
          {live && <Badge>On every wall now</Badge>}
        </CardTitle>
        <CardDescription>
          Your event poster. When you switch to it, every wall fades to the pubmat and hides everything else (photos, QR, text, countdowns) until you switch back. New guest photos wait and land once the photos are back.
        </CardDescription>
        <CardAction>
          {live ? (
            <Button variant="secondary" disabled={pending} onClick={() => toggle(false)}>
              <MonitorOffIcon data-icon="inline-start" />
              Back to photos
            </Button>
          ) : (
            <Button disabled={pending || !savedHasImage || dirty} onClick={() => toggle(true)} title={dirty ? "Save your changes first" : undefined}>
              <MonitorIcon data-icon="inline-start" />
              Show on every wall
            </Button>
          )}
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <FieldGroup>
          <Field>
            <FieldLabel>Pubmat</FieldLabel>
            {picker(s.assetId, (v) => set("assetId", v), "No pubmat")}
            <FieldDescription>Any shape works. A PNG or JPG at least as wide as your wall looks sharpest (up to 15 MB).</FieldDescription>
          </Field>
          <Field>
            <FieldLabel>Version for tall walls (optional)</FieldLabel>
            {picker(s.tallAssetId, (v) => set("tallAssetId", v), "Use the same pubmat")}
            <FieldDescription>Walls taller than they are wide show this one instead, if you have a portrait version.</FieldDescription>
          </Field>
          <div>
            <AssetUpload
              accept={IMAGE_ACCEPT}
              label="Upload pubmat"
              onUploaded={(a) => {
                setImages((xs) => [...xs, a]);
                // the first upload becomes the pubmat; a tall one fills the tall slot if the wide one is taken
                setS((x) => {
                  if (!x.assetId) return { ...x, assetId: a.id };
                  if (!x.tallAssetId && a.width && a.height && a.height > a.width) return { ...x, tallAssetId: a.id };
                  return x;
                });
              }}
            />
          </div>
          <Field>
            <FieldLabel>When the wall is a different shape</FieldLabel>
            <ToggleGroup type="single" variant="outline" size="sm" value={s.fit} onValueChange={(v) => v && set("fit", v as PubmatSettings["fit"])}>
              <ToggleGroupItem value="contain">Show the whole pubmat</ToggleGroupItem>
              <ToggleGroupItem value="cover">Fill the wall</ToggleGroupItem>
            </ToggleGroup>
            <FieldDescription>
              {s.fit === "contain" ? "Nothing is cut off. The space around it gets a backdrop." : "No empty space, but the edges that don’t fit the wall are cut off."}
            </FieldDescription>
          </Field>
          {s.fit === "contain" && (
            <Field>
              <FieldLabel>Around the pubmat</FieldLabel>
              <ToggleGroup type="single" variant="outline" size="sm" value={s.backdrop} onValueChange={(v) => v && set("backdrop", v as PubmatSettings["backdrop"])}>
                <ToggleGroupItem value="blur">Blurred pubmat</ToggleGroupItem>
                <ToggleGroupItem value="color">A plain color</ToggleGroupItem>
              </ToggleGroup>
            </Field>
          )}
          {s.fit === "contain" && s.backdrop === "color" && <ColorRow label="Color" value={s.color} onChange={(v) => set("color", v)} />}
        </FieldGroup>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">How it looks</span>
          <div className="flex items-end gap-3">
            <Preview label="Wide wall" aspect="16 / 9" className="w-2/3" src={main?.url ?? tall?.url ?? null} s={s} />
            <Preview label="Tall wall" aspect="9 / 16" className="w-[18%]" src={tall?.url ?? main?.url ?? null} s={s} />
            <Preview label="Square" aspect="1 / 1" className="w-[22%]" src={main?.url ?? tall?.url ?? null} s={s} />
          </div>
        </div>
      </CardContent>
      <CardFooter className="gap-2">
        <Button onClick={save} disabled={pending || !dirty}>
          Save
        </Button>
        {dirty && <span className="text-sm text-muted-foreground">Unsaved changes</span>}
      </CardFooter>
    </Card>
  );
}

/** A small wall of the given shape with the pubmat drawn the way the walls draw it. */
function Preview({ label, aspect, className, src, s }: { label: string; aspect: string; className: string; src: string | null; s: PubmatSettings }) {
  const contain = s.fit === "contain";
  return (
    <figure className={`${className} flex flex-col gap-1`}>
      <div className="relative overflow-hidden rounded-md border" style={{ aspectRatio: aspect, background: contain && s.backdrop === "color" ? s.color : "#000" }}>
        {src ? (
          <>
            {contain && s.backdrop === "blur" && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={src} alt="" className="absolute inset-0 size-full scale-110 object-cover" style={{ filter: "blur(10px) brightness(0.55) saturate(1.2)" }} />
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" className={`absolute inset-0 size-full ${contain ? "object-contain" : "object-cover"}`} />
          </>
        ) : (
          <span className="absolute inset-0 flex items-center justify-center p-1 text-center text-[10px] text-zinc-500">No pubmat yet</span>
        )}
      </div>
      <figcaption className="text-xs text-muted-foreground">{label}</figcaption>
    </figure>
  );
}
